import { useId } from 'react';

// Hover tooltip. Pass `focusable` for icon-only triggers so keyboard users can reach it.
export default function Tooltip({ text, children, focusable = false }) {
  const id = useId();
  if (!text) return children;
  return (
    <span className="tip">
      <span className="tip__trigger" tabIndex={focusable ? 0 : undefined} aria-describedby={id}>{children}</span>
      <span role="tooltip" id={id} className="tip__bubble">{text}</span>
    </span>
  );
}
