import { getViewer } from '@/lib/auth';
import { BottomNav } from '@/components/bottom-nav';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  const viewer = await getViewer();
  return (
    <div className="mx-auto min-h-dvh max-w-2xl">
      <main className="px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">{children}</main>
      <BottomNav isAdmin={viewer.isAdmin} />
    </div>
  );
}
