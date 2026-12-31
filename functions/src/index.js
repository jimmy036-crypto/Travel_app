import { setTimeout as delay } from 'node:timers/promises';
import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onValueWritten } from 'firebase-functions/v2/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onObjectFinalized } from 'firebase-functions/v2/storage';

import { createCollaborationService } from './collaboration.js';
import { CollaborationError } from './domain.js';
import { createParkingService } from './parking.js';
import { createTripDeletionService } from './tripDeletion.js';
import { createTravelJournalService } from './travelJournal.js';
import { createTravelMemoryArchiveService } from './travelMemoryArchive.js';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 10 });

const database = getDatabase();
const firestore = getFirestore();
const service = createCollaborationService({
  database,
  firestore,
});
const tripDeletionService = createTripDeletionService({
  database,
  firestore,
  bucket: getStorage().bucket(),
});
const parkingService = createParkingService({
  database,
  logger,
});
const travelJournalService = createTravelJournalService({ database, collaborationService: service });
const memoryArchiveService = createTravelMemoryArchiveService({ database, bucket: getStorage().bucket() });

const callable = (name, handler, options = null) => {
  const wrapped = async (request) => {
    try {
      return await handler(request.data, request.auth);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof CollaborationError) {
        throw new HttpsError(error.code, error.message, error.details);
      }
      logger.error(`${name} failed`, error);
      throw new HttpsError('internal', '服務暫時無法完成操作，請稍後再試。');
    }
  };
  return options ? onCall(options, wrapped) : onCall(wrapped);
};

export const createTrip = callable('createTrip', service.createTrip);
export const getOrCreateTripInvite = callable(
  'getOrCreateTripInvite',
  service.getOrCreateTripInvite,
);
export const rotateTripInvite = callable('rotateTripInvite', service.rotateTripInvite);
export const revokeTripInvite = callable('revokeTripInvite', service.revokeTripInvite);
export const redeemTripInvite = callable('redeemTripInvite', service.redeemTripInvite);
export const listTripMembers = callable('listTripMembers', service.listTripMembers);
export const removeTripMember = callable('removeTripMember', service.removeTripMember);
export const restoreTripMember = callable('restoreTripMember', service.restoreTripMember);
export const deleteTrip = callable('deleteTrip', tripDeletionService.deleteTrip);
export const saveTravelMemory = callable('saveTravelMemory', travelJournalService.saveTravelMemory);
export const saveTravelCollection = callable('saveTravelCollection', travelJournalService.saveTravelCollection);
export const cloneMemoryTrip = callable('cloneMemoryTrip', travelJournalService.cloneMemoryTrip);
export const requestTravelMemoryPreservation = callable('requestTravelMemoryPreservation', memoryArchiveService.requestTravelMemoryPreservation, { timeoutSeconds: 540, maxInstances: 2 });
export const deleteTravelMemory = callable('deleteTravelMemory', memoryArchiveService.deleteTravelMemory);
export const saveMemoryCover = callable('saveMemoryCover', memoryArchiveService.saveMemoryCover, { timeoutSeconds: 60 });
export const searchParking = callable(
  'searchParking',
  parkingService.searchParking,
  {
    secrets: ['TDX_CLIENT_ID', 'TDX_CLIENT_SECRET'],
    timeoutSeconds: 20,
    maxInstances: 2,
    concurrency: 20,
  },
);

export const processTripDeletion = onValueWritten(
  {
    ref: '/tripDeletions/{roomId}',
    retry: true,
    timeoutSeconds: 540,
    maxInstances: 2,
    concurrency: 1,
  },
  async (event) => {
    if (!event.data.after.exists()) return;
    const result = await tripDeletionService.processTripDeletion(event.params.roomId);
    if (result?.retryRequired) {
      throw new Error(result.busy
        ? 'Trip deletion worker lease is busy; retry required.'
        : 'Trip deletion has more bounded cleanup work; retry required.');
    }
  },
);

export const processTravelMemoryArchive = onValueWritten(
  { ref: '/travelMemoryArchives/{uid}/{roomId}/summary/state', retry: true, timeoutSeconds: 540, maxInstances: 2, concurrency: 1 },
  async (event) => {
    if (!event.data.after.exists()) return;
    const { uid, roomId } = event.params;
    // Read current state: delayed queued events must never reopen a deletion.
    const state = (await database.ref(`travelMemoryArchives/${uid}/${roomId}/summary/state`).get()).val();
    const result = ['deleting', 'deleted'].includes(state)
      ? await memoryArchiveService.processTravelMemoryDeletion(uid, roomId)
      : await memoryArchiveService.processTravelMemoryPreservation(uid, roomId);
    if (result.retryRequired) throw new Error('Personal memory has more bounded work or an active lease; retry required.');
  },
);

export const resumeTravelMemoryDeletion = onValueWritten(
  { ref: '/personalTravel/{uid}/deletedMemories/{roomId}', retry: true, timeoutSeconds: 540, maxInstances: 2, concurrency: 1 },
  async (event) => {
    if (!event.data.after.exists()) return;
    const result = await memoryArchiveService.processTravelMemoryDeletion(event.params.uid, event.params.roomId);
    if (result.retryRequired) throw new Error('Personal memory deletion has more bounded cleanup work; retry required.');
  },
);

export const cleanupFinalizedMemoryObject = onObjectFinalized(
  { region: 'us-east1', retry: true, maxInstances: 2, concurrency: 4 },
  async (event) => {
    const clean = () => memoryArchiveService.cleanupFinalizedMemoryObject(event.data);
    if (!(await clean()).retryRequired) return;
    // Finalization may arrive just before the callable commits. Recheck before requesting redelivery.
    await delay(1000);
    if ((await clean()).retryRequired) throw new Error('Cover upload is still being committed.');
  },
);

export const cleanupReplacedMemoryCover = onValueWritten(
  { ref: '/personalTravel/{uid}/covers/{roomId}', retry: true, maxInstances: 2 },
  async ({ params, data }) => {
    await memoryArchiveService.cleanupReplacedMemoryCover(params.uid, params.roomId, data.before.val(), data.after.val());
  },
);

export const cleanupDeletedTripStorageObject = onObjectFinalized(
  {
    region: 'us-east1',
    retry: true,
    maxInstances: 2,
    concurrency: 4,
  },
  async (event) => {
    await tripDeletionService.cleanupFinalizedDeletedTripObject(event.data);
  },
);

export const syncTripMemberAccess = onValueWritten(
  {
    ref: '/roomAccess/{roomId}/members/{uid}',
    retry: true,
  },
  async (event) => {
    const { roomId, uid } = event.params;
    const current = event.data.after.val();
    if (current) {
      // Active grants must always be derived from the canonical RTDB record at
      // execution time. Event delivery can be delayed until after a rollback;
      // trusting event.data.after here could resurrect a revoked Storage ACL.
      await service.syncMemberAccess(roomId, uid);
      return;
    }

    const previous = event.data.before.val();
    if (!previous) return;
    const previousVersion = Number(previous.aclVersion);
    const eventTime = Date.parse(String(event.time || ''));
    await service.syncMemberAccess(roomId, uid, {
      ...previous,
      status: 'removed',
      aclVersion: Number.isSafeInteger(previousVersion) && previousVersion > 0
        ? previousVersion + 1
        : 2,
      updatedAt: Number.isFinite(eventTime) ? eventTime : Number(previous.updatedAt) || 1,
    });
  },
);
