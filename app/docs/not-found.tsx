import Link from 'next/link';

export default function DocsNotFound() {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <h1 className="text-lg font-semibold text-gray-900 dark:text-white">Manual page not found</h1>
      <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
        This note is not part of the in-app manual.
      </p>
      <Link
        href="/docs"
        className="mt-4 inline-block text-sm text-blue-700 no-underline hover:underline dark:text-blue-300"
      >
        Back to the manual
      </Link>
    </div>
  );
}
