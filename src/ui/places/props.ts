import type { RefObject } from 'react';

/** What App gives to the page of a place. */
export interface PlaceProps {
  /** The title: it takes the focus when the visitor arrives by a control that is gone. */
  titleRef: RefObject<HTMLHeadingElement | null>;
  /** The text beside the model, or under it in an upright window. The studio frames its subject in what it leaves free;
   *  anything else that has to stay clear says on which side it is with `data-covers="top | bottom | left | right"`. */
  columnRef: RefObject<HTMLElement | null>;
}
