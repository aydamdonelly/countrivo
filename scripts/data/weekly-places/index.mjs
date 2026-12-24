/*
 * This week's place: all the places, in blocks of thirty. The first of a block is written for the week the block begins
 * in (the first block begins on FIRST_WEEK, a Monday, Europe/Berlin); the server deals the other twenty-nine to the weeks
 * after it with its secret, so this order tells nobody the calendar. Append new places as a whole block at the end and
 * never move one: a week that has begun must keep its place, because clues are out and guesses are stored against it.
 */
import { PLACES_A } from './a.mjs';
import { PLACES_B } from './b.mjs';
import { PLACES_C } from './c.mjs';
import { PLACES_D } from './d.mjs';
import { PLACES_E } from './e.mjs';

export const FIRST_WEEK = '2026-12-28';
export const WEEKLY_PLACES = [...PLACES_A, ...PLACES_B, ...PLACES_C, ...PLACES_D, ...PLACES_E];
