import type { ReactNode } from 'react';

interface Props {
  sidebar: ReactNode;
  children: ReactNode;
}

export default function Layout({ sidebar, children }: Props) {
  return (
    <div className="flex flex-1 min-h-0 flex-col md:flex-row">
      {sidebar}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-slate-100 dark:bg-[#0A0F1E]">
        {children}
      </div>
    </div>
  );
}
