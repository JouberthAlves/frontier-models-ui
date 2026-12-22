const PATHS = {
  back: 'M12.5 4 6.5 10l6 6',
  forward: 'M7.5 4l6 6-6 6',
  up: 'M4 13l6-6 6 6',
  down: 'M4 7l6 6 6-6',
  close: 'M5 5l10 10M15 5 5 15'
};

export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
