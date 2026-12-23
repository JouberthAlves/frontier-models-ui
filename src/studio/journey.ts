import { clamp01 } from '../lib/math';
import type { Place } from '../state/store';
import { TRIP } from './camera';

/** Seconds a journey takes to pick up speed, or to turn back halfway. */
const TURN = 0.07;
const RATE = 1 / (TRIP - TURN);

/** How much each place is there, from 0 to 1. Two of them cross during a journey; a journey cut halfway leaves three on
 *  their way, each from where it was. A place that stands on another one keeps it there. */
export function createJourney(parentOf: (place: Place) => Place | undefined, places: Place[], first: Place) {
  const there = new Map(places.map(place => [place, { amount: 0, speed: 0 }]));
  let wanted = new Set<Place>();

  function want(place: Place) {
    wanted = new Set();
    for (let at: Place | undefined = place; at; at = parentOf(at)) wanted.add(at);
  }
  function arrive() {
    there.forEach((state, place) => {
      state.amount = wanted.has(place) ? 1 : 0;
      state.speed = 0;
    });
  }
  want(first);
  arrive();

  return {
    amount: (place: Place) => there.get(place)?.amount ?? 0,
    go: want,
    /** No journey: everything is where it was going. */
    arrive,
    step(dt: number): boolean {
      let moving = false;
      there.forEach((state, place) => {
        const to = wanted.has(place) ? 1 : 0;
        if (state.amount === to) return;
        const way = to ? RATE : -RATE;
        const lag = 1 - Math.exp(-dt / TURN);
        state.amount = clamp01(state.amount + way * dt + (state.speed - way) * TURN * lag);
        // Wanted again at the last moment it still runs on a little, but at 0 it would let its pictures go for good.
        if (to) state.amount = Math.max(1e-4, state.amount);
        state.speed += (way - state.speed) * lag;
        if (state.amount === to) state.speed = 0;
        else moving = true;
      });
      return moving;
    }
  };
}
