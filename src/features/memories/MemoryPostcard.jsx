import React from 'react';
import coastalRailway from './coastal-railway.webp';
import './postcard.css';

export function MemoryPostcard({ stamped = false }) {
  return (
    <div
      className="memory-postcard"
      aria-hidden="true"
      data-testid="memory-postcard"
      data-stamped={stamped}
    >
      <img src={coastalRailway} width="1080" height="360" alt="" draggable={false} />
      {stamped && (
        <span className="memory-postcard__postmark">
          <span className="memory-postcard__seal" />
          <span className="memory-postcard__lines" />
        </span>
      )}
    </div>
  );
}
