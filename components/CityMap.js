"use client";

import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const norm = (s = "") => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");

// Fallback coordinates, used only if the API doesn't send lat/lng for a city.
const CITY_COORDS = {
  mumbai: [19.076, 72.8777], delhi: [28.6139, 77.209], newdelhi: [28.6139, 77.209],
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946],
  hyderabad: [17.385, 78.4867], chennai: [13.0827, 80.2707], kolkata: [22.5726, 88.3639],
  pune: [18.5204, 73.8567], ahmedabad: [23.0225, 72.5714], jaipur: [26.9124, 75.7873],
  lucknow: [26.8467, 80.9462], chandigarh: [30.7333, 76.7794], gurugram: [28.4595, 77.0266],
  gurgaon: [28.4595, 77.0266], noida: [28.5355, 77.391], indore: [22.7196, 75.8577],
  bhopal: [23.2599, 77.4126], kochi: [9.9312, 76.2673], surat: [21.1702, 72.8311],
  nagpur: [21.1458, 79.0882], patna: [25.5941, 85.1376], vadodara: [22.3072, 73.1812],
  coimbatore: [11.0168, 76.9558], visakhapatnam: [17.6868, 83.2185],
  thiruvananthapuram: [8.5241, 76.9366], mysuru: [12.2958, 76.6394],
  dehradun: [30.3165, 78.0322], ranchi: [23.3441, 85.3096], guwahati: [26.1445, 91.7362],
  bhubaneswar: [20.2961, 85.8245], goa: [15.4909, 73.8278], panaji: [15.4909, 73.8278],
  udaipur: [24.5854, 73.7125], jodhpur: [26.2389, 73.0243], kota: [25.2138, 75.8648],
};

export const getCoords = (c) => {
  const lat = c.lat ?? c.latitude;
  const lng = c.lng ?? c.lon ?? c.longitude;
  if (lat != null && lng != null) return [Number(lat), Number(lng)];
  return CITY_COORDS[norm(c.city)] ?? null;
};

function pinIcon(size, selected) {
  const fill = selected ? "#ffffff" : "#b9d63b";
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size], // tip of the pin sits on the city
    html: `
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))">
        <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" fill="${fill}" stroke="#0e0e12" stroke-width="1.2"/>
        <circle cx="12" cy="10" r="2.8" fill="#0e0e12"/>
      </svg>`,
  });
}

function FitToPins({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) {
      map.setView([22.5, 79], 4.6);
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 8);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 7 });
  }, [points, map]);
  return null;
}

export default function CityMap({ cities = [], metricOf, selectedCity, onSelectCity, height = 460 }) {
  const pins = useMemo(
    () => cities.map((c) => ({ c, pos: getCoords(c) })).filter((p) => p.pos),
    [cities]
  );
  const max = Math.max(1, ...pins.map((p) => metricOf(p.c)));
  const points = useMemo(() => pins.map((p) => p.pos), [pins]);

  return (
    <MapContainer
      center={[22.5, 79]}
      zoom={4.6}
      zoomSnap={0.5}
      minZoom={4}
      scrollWheelZoom={false}
      style={{ height, width: "100%", borderRadius: 16, background: "#0e0e12" }}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_4jgl_1_772fb14a016ef868492c6ad0"
        attribution='&copy; OpenStreetMap &copy; CARTO'
      />
      <FitToPins points={points} />
      {pins.map(({ c, pos }) => {
        const v = metricOf(c);
        const size = 26 + Math.round(16 * Math.sqrt(v / max)); // 26–42px
        const selected = selectedCity === c.city;
        return (
          <Marker
            key={`${c.state}-${c.city}`}
            position={pos}
            icon={pinIcon(size, selected)}
            zIndexOffset={selected ? 1000 : 0}
            eventHandlers={{ click: () => onSelectCity(c) }}
          >
            <Tooltip direction="top" offset={[0, -size]} opacity={1}>
              <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                <b>{c.city}</b>, {c.state}
                <br />
                {c.clubs} clubs · {c.members} members
                <br />
                {c.paid} paid · {c.charter} charter
              </div>
            </Tooltip>
          </Marker>
        );
      })}
    </MapContainer>
  );
}