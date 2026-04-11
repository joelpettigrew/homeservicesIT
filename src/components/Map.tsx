import React, { useEffect, useState, useCallback } from 'react';
import { GoogleMap, useJsApiLoader, Marker, InfoWindow, DirectionsRenderer } from '@react-google-maps/api';

import { getGeocode } from '../firebase';

const containerStyle = {
  width: '100%',
  height: '400px',
  borderRadius: '1.5rem'
};

const center = {
  lat: 39.8283,
  lng: -98.5795 // Center of USA
};

interface Pin {
  id: string;
  address: string;
  title?: string;
  description?: string;
  position?: { lat: number, lng: number };
  type?: 'job' | 'start' | 'end';
}

interface MapProps {
  pins: Pin[];
  zoom?: number;
  directions?: google.maps.DirectionsResult | null;
}

export const MapComponent: React.FC<MapProps> = ({ pins, zoom = 12, directions }) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey || ''
  });

  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [geocodedPins, setGeocodedPins] = useState<Pin[]>([]);
  const [selectedPin, setSelectedPin] = useState<Pin | null>(null);
  const [error, setError] = useState<string | null>(null);

  const geocodeAddress = useCallback(async (pin: Pin): Promise<Pin | null> => {
    // Try utility first (which has caching and fallbacks)
    try {
      const location = await getGeocode(pin.address);
      if (location) {
        return {
          ...pin,
          position: location
        };
      }
    } catch (err) {
      console.warn('Utility geocoding failed, trying Google Maps Geocoder:', err);
    }

    // Fallback to Google Maps Geocoder if loaded
    if (!window.google) return null;
    const geocoder = new google.maps.Geocoder();
    
    try {
      const result = await new Promise<google.maps.GeocoderResult[]>((resolve, reject) => {
        geocoder.geocode({ address: pin.address }, (results, status) => {
          if (status === 'OK' && results) {
            resolve(results);
          } else {
            reject(status);
          }
        });
      });

      if (result[0]) {
        return {
          ...pin,
          position: {
            lat: result[0].geometry.location.lat(),
            lng: result[0].geometry.location.lng()
          }
        };
      }
    } catch (error) {
      console.error(`Geocoding failed for ${pin.address}:`, error);
      if (error === 'REQUEST_DENIED') {
        setError('API Key restricted or Geocoding API not enabled.');
      }
    }
    return null;
  }, []);

  useEffect(() => {
    if (isLoaded && pins.length > 0) {
      const geocodeAll = async () => {
        const results = await Promise.all(pins.map(p => geocodeAddress(p)));
        const validResults = results.filter((p): p is Pin => p !== null);
        setGeocodedPins(validResults);

        if (validResults.length === 0 && pins.length > 0) {
          setError('Could not locate addresses on map. Check API configuration.');
        }

        if (validResults.length > 0 && map && !directions) {
          const bounds = new google.maps.LatLngBounds();
          validResults.forEach(p => {
            if (p.position) bounds.extend(p.position);
          });
          map.fitBounds(bounds);
          if (validResults.length === 1) {
            map.setZoom(zoom);
          }
        }
      };
      geocodeAll();
    }
  }, [isLoaded, pins, geocodeAddress, map, zoom, directions]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
  }, []);

  if (!apiKey) {
    return (
      <div className="w-full h-[400px] bg-slate-50 rounded-3xl flex flex-col items-center justify-center p-8 text-center border border-slate-100">
        <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-4">
          <span className="text-brand-navy font-bold text-xl">!</span>
        </div>
        <h3 className="text-brand-deep font-bold mb-2">Google Maps API Key Missing</h3>
        <p className="text-slate-700 text-sm max-w-xs">
          Please add <code className="bg-slate-100 px-1 rounded">VITE_GOOGLE_MAPS_API_KEY</code> to your environment variables in Settings.
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full h-[400px] bg-red-50 rounded-3xl flex flex-col items-center justify-center p-8 text-center border border-red-100">
        <h3 className="text-red-900 font-bold mb-2">Map Load Error</h3>
        <p className="text-red-700 text-sm">
          {loadError.message || 'The Google Maps API failed to load. Check your API key and project settings.'}
        </p>
      </div>
    );
  }

  if (!isLoaded) return (
    <div className="w-full h-[400px] bg-slate-100 rounded-3xl flex items-center justify-center animate-pulse">
      <p className="text-slate-400 font-medium">Loading Map...</p>
    </div>
  );

  return (
    <div className="relative">
      {error && (
        <div className="absolute top-4 left-4 right-4 z-10 bg-white/90 backdrop-blur p-3 rounded-xl border border-red-100 shadow-lg flex items-center gap-3">
          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
          <p className="text-xs font-bold text-red-600">{error}</p>
        </div>
      )}
      <GoogleMap
      mapContainerStyle={containerStyle}
      center={center}
      zoom={zoom}
      onLoad={onLoad}
      onUnmount={onUnmount}
      options={{
        styles: [
          {
            "featureType": "all",
            "elementType": "geometry.fill",
            "stylers": [{ "weight": "2.00" }]
          },
          {
            "featureType": "all",
            "elementType": "geometry.stroke",
            "stylers": [{ "color": "#9c9c9c" }]
          },
          {
            "featureType": "all",
            "elementType": "labels.text",
            "stylers": [{ "visibility": "on" }]
          },
          {
            "featureType": "landscape",
            "elementType": "all",
            "stylers": [{ "color": "#f2f2f2" }]
          },
          {
            "featureType": "landscape",
            "elementType": "geometry.fill",
            "stylers": [{ "color": "#ffffff" }]
          },
          {
            "featureType": "landscape.man_made",
            "elementType": "geometry.fill",
            "stylers": [{ "color": "#ffffff" }]
          },
          {
            "featureType": "poi",
            "elementType": "all",
            "stylers": [{ "visibility": "off" }]
          },
          {
            "featureType": "road",
            "elementType": "all",
            "stylers": [{ "saturation": -100 }, { "lightness": 45 }]
          },
          {
            "featureType": "road",
            "elementType": "geometry.fill",
            "stylers": [{ "color": "#eeeeee" }]
          },
          {
            "featureType": "road",
            "elementType": "labels.text.fill",
            "stylers": [{ "color": "#7b7b7b" }]
          },
          {
            "featureType": "road",
            "elementType": "labels.text.stroke",
            "stylers": [{ "color": "#ffffff" }]
          },
          {
            "featureType": "road.highway",
            "elementType": "all",
            "stylers": [{ "visibility": "simplified" }]
          },
          {
            "featureType": "road.arterial",
            "elementType": "labels.icon",
            "stylers": [{ "visibility": "off" }]
          },
          {
            "featureType": "transit",
            "elementType": "all",
            "stylers": [{ "visibility": "off" }]
          },
          {
            "featureType": "water",
            "elementType": "all",
            "stylers": [{ "color": "#46bcec" }, { "visibility": "on" }]
          },
          {
            "featureType": "water",
            "elementType": "geometry.fill",
            "stylers": [{ "color": "#c8d7d4" }]
          },
          {
            "featureType": "water",
            "elementType": "labels.text.fill",
            "stylers": [{ "color": "#070707" }]
          },
          {
            "featureType": "water",
            "elementType": "labels.text.stroke",
            "stylers": [{ "color": "#ffffff" }]
          }
        ]
      }}
    >
      {directions && (
        <DirectionsRenderer 
          directions={directions}
          options={{
            suppressMarkers: true,
            polylineOptions: {
              strokeColor: '#272757',
              strokeWeight: 5,
              strokeOpacity: 0.8
            }
          }}
        />
      )}

      {geocodedPins.map(pin => (
        <Marker
          key={pin.id}
          position={pin.position!}
          onClick={() => setSelectedPin(pin)}
          icon={{
            url: pin.type === 'start' 
              ? 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png' 
              : pin.type === 'end' 
                ? 'https://maps.google.com/mapfiles/ms/icons/red-dot.png' 
                : 'https://maps.google.com/mapfiles/ms/icons/purple-dot.png'
          }}
        />
      ))}

      {selectedPin && selectedPin.position && (
        <InfoWindow
          position={selectedPin.position}
          onCloseClick={() => setSelectedPin(null)}
        >
          <div className="p-2 max-w-[200px]">
            <h4 className="font-bold text-gray-900 text-sm mb-1">{selectedPin.title || 'Address'}</h4>
            <p className="text-xs text-gray-600 mb-2">{selectedPin.address}</p>
            {selectedPin.description && (
              <p className="text-xs font-bold text-brand-navy">{selectedPin.description}</p>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
    </div>
  );
};
