"use client";

/*
 * The door to the map quiz. The quiz and the outlines it tests every tap against are a quarter megabyte of
 * script, and every quiz page shares one route: imported directly, they travelled to each flag and capital
 * page as well. Through this door the browser asks for them only where a map quiz is on the page. The quiz
 * is still in the first HTML; its script is named there too, so it loads beside the page and not after it.
 */
import dynamic from "next/dynamic";

export const MapQuiz = dynamic(() => import("./map-quiz").then(module => module.MapQuiz));
