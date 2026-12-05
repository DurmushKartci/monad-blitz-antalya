export type IconSize = 'sm' | 'md' | 'lg';

/** Sprite ikonu (design/assets). name: "sun", "alert", "copy"… ("i-" öneki olmadan). */
export function Icon({ name, size = 'md', className = '' }: { name: string; size?: IconSize; className?: string }) {
  const cls = ['icon', size === 'sm' && 'icon--sm', size === 'lg' && 'icon--lg', className].filter(Boolean).join(' ');
  return (
    <svg className={cls} aria-hidden="true" focusable="false">
      <use href={`#i-${name}`} />
    </svg>
  );
}
