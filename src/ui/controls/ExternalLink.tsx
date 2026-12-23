import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/i18n';

interface ExternalLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export function ExternalLink({ href, className = 'button', children }: ExternalLinkProps) {
  const { t } = useI18n();
  return (
    <a className={className} href={href} target="_blank" rel="noopener">
      {children}
      <span className="hidden"> {t.newTab}</span>
    </a>
  );
}
