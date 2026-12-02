"use client";

type StreetViewProps = {
  lat: number;
  lng: number;
  heading?: number;
  pitch?: number;
  fov?: number;
};

export default function StreetView({
  lat,
  lng,
  heading = 0,
  pitch = 0,
  fov = 90,
}: StreetViewProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const directStreetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}&heading=${heading}&pitch=${pitch}`;

  if (!apiKey) {
    return (
      <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-slate-900 text-white p-6">
        <div className="max-w-md w-full bg-slate-800/90 backdrop-blur-md rounded-2xl p-6 border border-slate-700 shadow-2xl text-center">
          <h2 className="text-lg font-bold mb-1">Google Street View Setup</h2>
          <p className="text-xs text-slate-300 mb-4 leading-relaxed">
            To view the embedded 360 Street View panorama directly in this page,
            add <code className="bg-slate-950 px-1.5 py-0.5 rounded text-blue-300">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to{" "}
            <code className="bg-slate-950 px-1.5 py-0.5 rounded text-blue-300">.env.local</code>.
          </p>
          <div className="space-y-2">
            <a
              href={directStreetViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-md text-center"
            >
              Open this location in Google Street View
            </a>
            <p className="text-[11px] text-slate-400">
              Coordinates: {lat.toFixed(4)}, {lng.toFixed(4)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const embedUrl = `https://www.google.com/maps/embed/v1/streetview?key=${apiKey}&location=${lat},${lng}&heading=${heading}&pitch=${pitch}&fov=${fov}`;

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden">
      <iframe
        title="Google Street View Panorama"
        src={embedUrl}
        width="100%"
        height="100%"
        style={{ border: 0 }}
        loading="lazy"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        className="w-full h-full"
      />
    </div>
  );
}
