import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ z: string; x: string; y: string }> }
) {
  const { z, x, y } = await context.params;

  const zNum = Number.parseInt(z, 10);
  const xNum = Number.parseInt(x, 10);
  const yNum = Number.parseInt(y.replace(/\.png$/, ""), 10);

  if (
    !Number.isInteger(zNum) ||
    !Number.isInteger(xNum) ||
    !Number.isInteger(yNum) ||
    zNum < 0 ||
    zNum > 20 ||
    xNum < 0 ||
    yNum < 0
  ) {
    return NextResponse.json({ error: "Invalid tile coordinates" }, { status: 400 });
  }

  const apiKey = process.env.CARTO_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "CARTO_API_KEY is not configured" },
      { status: 500 }
    );
  }

  const tileUrl = `https://a.basemaps.cartocdn.com/rastertiles/voyager/${zNum}/${xNum}/${yNum}.png?key=${encodeURIComponent(apiKey)}`;

  try {
    const upstream = await fetch(tileUrl, {
      next: { revalidate: 86400 },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream tile error (${upstream.status})` },
        { status: upstream.status }
      );
    }

    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/png",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tile fetch failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
