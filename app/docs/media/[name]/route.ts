import { NextResponse } from 'next/server';
import { isSafeMediaFileName } from '@/lib/docs/manualCatalog';
import { readManualMedia } from '@/lib/docs/manualFs.server';

type Props = {
  params: Promise<{ name: string }>;
};

export async function GET(_request: Request, { params }: Props) {
  const { name } = await params;
  if (!isSafeMediaFileName(name)) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 });
  }
  const media = readManualMedia(name);
  if (!media) {
    return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(media.bytes), {
    headers: {
      'Content-Type': media.contentType,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
