import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Classroom } from '../types';

// Fix for default marker icons in Leaflet + React
// @ts-ignore
import icon from 'leaflet/dist/images/marker-icon.png';
// @ts-ignore
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface ClassroomMapProps {
  classrooms: Classroom[];
  onMapClick: (lat: number, lng: number) => void;
  selectedPos: [number, number] | null;
  newClass?: { radius: number };
  editingClass?: Classroom | null;
}

function MapEvents({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export default function ClassroomMap({ classrooms, onMapClick, selectedPos, newClass, editingClass }: ClassroomMapProps) {
  const defaultCenter: [number, number] = [21.4669, 83.9812];

  return (
    <div className="h-[450px] w-full border border-[#1F1F1F] relative z-0 rounded-xl overflow-hidden shadow-2xl">
      <MapContainer 
        center={defaultCenter} 
        zoom={15} 
        className="h-full w-full grayscale contrast-125"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        
        <MapEvents onClick={onMapClick} />

        {classrooms.map((cls) => (
          <Circle
            key={cls.id}
            center={[cls.latitude, cls.longitude]}
            radius={cls.radius_meters}
            pathOptions={{ color: '#3B82F6', fillColor: '#3B82F6', fillOpacity: 0.1, weight: 1 }}
          />
        ))}

        {selectedPos && (
          <>
            <Marker position={selectedPos} />
            <Circle 
              center={selectedPos} 
              radius={editingClass ? editingClass.radius_meters : (newClass?.radius || 100)} 
              pathOptions={{ color: '#FAFAFA', fillColor: '#FAFAFA', fillOpacity: 0.1, dashArray: '8, 8', weight: 2 }}
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}
