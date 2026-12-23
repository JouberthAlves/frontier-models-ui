import { useRef } from 'react';
import { promptKeys } from '../../data/archive';
import { layOn, useFrame } from '../lay';

/** The sheets of the prompts: the page writes on them. */
export function Papers() {
  const papers = useRef<(HTMLDivElement | null)[]>([]);
  useFrame(({ sheets, sheetOnTop }) => {
    papers.current.forEach((paper, i) => {
      if (!paper || !sheets[i].w) return;
      const { w, h } = sheets[i];
      paper.style.width = `${w}px`;
      paper.style.height = `${h}px`;
      layOn(paper, sheets[i], w, h);
      paper.classList.toggle('is-behind', i !== sheetOnTop);
    });
  });
  return promptKeys.map((key, i) => (
    <div
      key={key}
      ref={element => {
        papers.current[i] = element;
      }}
      className="still__paper"
    />
  ));
}
