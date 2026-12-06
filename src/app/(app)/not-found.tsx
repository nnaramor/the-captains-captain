import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mt-10 text-center">
      <h1 className="text-lg font-bold">Not found</h1>
      <Link href="/" className="mt-3 inline-block font-semibold text-court">Home</Link>
    </div>
  );
}
