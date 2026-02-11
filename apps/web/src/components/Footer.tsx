export default function Footer() {
  return (
    <footer className="border-t border-gray-800 px-6 py-2 text-xs text-gray-600 flex items-center justify-between">
      <span>GovConBizSim v1.0 &mdash; SLM Holdings</span>
      <span>&copy; {new Date().getFullYear()} All rights reserved</span>
    </footer>
  );
}
