import { NextResponse, type NextRequest } from 'next/server';
import { preferenceCookie } from '@/i18n/preference';

export function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (
    // NextURL can normalize numeric loopback addresses to localhost.
    !origin ||
    origin !== request.nextUrl.protocol + '//' + request.headers.get('host') ||
    (site && site !== 'same-origin') ||
    request.headers.get('x-reset-preferences') !== '1'
  )
    return new Response(null, { status: 403 });
  const response = new NextResponse(null, {
    status: 204,
    headers: { 'Cache-Control': 'private, no-store' },
  });
  response.cookies.set(preferenceCookie, '', {
    maxAge: 0,
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
  });
  return response;
}
