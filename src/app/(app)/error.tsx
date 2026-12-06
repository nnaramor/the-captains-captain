'use client';
import { Button } from '@/components/ui';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mt-10 space-y-3 text-center">
      <h1 className="text-lg font-bold">That didn&apos;t work</h1>
      <p className="text-sm text-ink-muted">{error.message || 'Something went wrong.'}</p>
      <Button onClick={reset} variant="secondary">Try again</Button>
    </div>
  );
}
