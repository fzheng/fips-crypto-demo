import ThemeToggle from './ThemeToggle';
import { dependencies } from '../../package.json';

export default function DemoHeader({ back }: { back?: string }) {
  return (
    <header className="demo-header">
      {back ? (
        <a href="#" className="demo-back">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          {back}
        </a>
      ) : (
        <span className="demo-brand">
          <svg width="30" height="32" viewBox="0 0 30 32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 2 27 8v9q0 7-12 13Q3 24 3 17V8Z" />
            <path d="m9 15 5 5 8-9" />
          </svg>
          fips-crypto
        </span>
      )}
      <a className="demo-version" href={'https://www.npmjs.com/package/fips-crypto/v/' + dependencies['fips-crypto']}
        target="_blank" rel="noopener noreferrer">
        {back && <span className="hidden sm:inline">fips-crypto </span>}v{dependencies['fips-crypto']}
      </a>
      <ThemeToggle />
    </header>
  );
}
