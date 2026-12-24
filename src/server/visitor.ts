/**
 * How the proxy tells a page whether this browser came with a valid device cookie. The proxy sets the header
 * on every request it sees; where it does not run (files and pages that are the same for everyone) the
 * header can only come from outside, and all it can do there is spare the sender the reads about itself.
 * No "server-only" here: the proxy imports this file.
 */
export const VISITOR_HEADER = "x-cv-visitor";
export const NEW_VISITOR = "new";
