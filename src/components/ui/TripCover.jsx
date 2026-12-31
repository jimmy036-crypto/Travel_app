import React from 'react';
import './tripCover.css';

export default function TripCover({ children, className = '' }) {
  return <div className={`trip-cover ${className}`}>{children}</div>;
}
