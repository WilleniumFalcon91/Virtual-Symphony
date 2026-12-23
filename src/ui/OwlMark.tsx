/**
 * The Music School's mark: Professor Owl, drawn in line so it sits with the
 * hall's gold hairlines. Blinks now and then (see .owl-mark in styles.css).
 */
export function OwlMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="owl-mark" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path
        className="owl-mark__body"
        d="M9 9 L7.6 4.4 L12.6 7.1 Q16 6 19.4 7.1 L24.4 4.4 L23 9 Q26 13 25.5 19 Q24.6 27.6 16 28 Q7.4 27.6 6.5 19 Q6 13 9 9 Z"
      />
      <g className="owl-mark__eyes">
        <circle className="owl-mark__eye" cx="12.3" cy="13.6" r="3.3" />
        <circle className="owl-mark__eye" cx="19.7" cy="13.6" r="3.3" />
        <circle className="owl-mark__pupil" cx="12.6" cy="13.8" r="1.35" />
        <circle className="owl-mark__pupil" cx="19.4" cy="13.8" r="1.35" />
      </g>
      <path className="owl-mark__beak" d="M15 16.8 L16 18.8 L17 16.8 Z" />
      <path className="owl-mark__feathers" d="M12.4 22 q1.2 1.1 2.4 0 M17.2 22 q1.2 1.1 2.4 0 M14.8 24.7 q1.2 1.1 2.4 0" />
    </svg>
  );
}
