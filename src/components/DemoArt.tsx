/** Decorative illustrations for the two entry points. */
export default function DemoArt({ bitcoin = false }: { bitcoin?: boolean }) {
  const id = bitcoin ? 'coin' : 'shield';
  return (
    <svg aria-hidden="true" className="demo-art" viewBox="0 0 400 132" fill="none">
      <defs>
        <pattern id={id + '-dots'} x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1" fill="currentColor" opacity=".22" />
        </pattern>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2=".9">
          <stop stopColor={bitcoin ? '#ffdf80' : '#71efdd'} />
          <stop offset="1" stopColor={bitcoin ? '#f07915' : '#3276eb'} />
        </linearGradient>
      </defs>
      <rect width="400" height="132" fill={'url(#' + id + '-dots)'} />
      <g stroke="currentColor" strokeWidth="1.5">
        <circle cx="200" cy="66" r="55" opacity=".2" />
        <circle cx="200" cy="66" r="48" strokeDasharray="2 6" opacity=".45" />
        {[false, true].map(flip => (
          <g key={String(flip)} transform={flip ? 'translate(400 0) scale(-1 1)' : undefined}>
            <path opacity=".52" d="M28 66h140m-100-36h43l36 36-36 36H68" />
            {[26, 56, 86, 116].map(x => <circle key={x} cx={x} cy="66" r="2.2" fill="currentColor" />)}
            {[30, 102].map(y => <rect key={y} x="60" y={y-4} width="8" height="8" rx="2" />)}
          </g>
        ))}
      </g>
      {bitcoin ? (
        <g transform="rotate(14 200 66)">
          <circle cx="200" cy="66" r="39" fill="url(#coin)" />
          <circle cx="200" cy="66" r="34" stroke="#804000" strokeWidth="1.5" opacity=".4" />
          <path d="M194 43v8m10-8v8m-10 30v8m10-8v8m-18-38h17c15 0 15 14 0 14h-11 13c16 0 16 16 0 16h-19m6 0V51"
            stroke="#492400" strokeWidth="4.6" strokeLinejoin="round" />
        </g>
      ) : (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M200 24q14 10 34 13v27q0 27-34 43-34-16-34-43V37q20-3 34-13Z" fill="url(#shield)" />
          <path d="M184 49h32v22h-16l-11 9v-9h-5Z" stroke="#082c52" strokeWidth="4" />
          {[193,200,207].map(x => <circle key={x} cx={x} cy="60" r="2" fill="#082c52" />)}
        </g>
      )}
    </svg>
  );
}
