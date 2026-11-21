# figures — draws a chart in the log, and states its numbers in words

`chart-render` plots numbers as a chart in the log: bars across a category axis, or a line
with markers, with one or several series. The human sees the picture, and the answer states
the number of points plotted, the axis span, the range, total, mean, and peak, and lists the
points as numbers. That reading lets the agent check a plot it cannot see: a peak in the
wrong bucket means the points went in the wrong order.

Points are `[label, value]`, and a value is a bare number, for example `412`, with the unit in
`unit` and in the label. The tool refuses a value that is not a number, and the answer names the
point and the cell, so the next call can be right.

The app keeps the plot as data, so it redraws when the theme changes and when the log reopens. A
multi-series plot carries a legend, and the series step down in strength so one series does not
dominate.

The tool plots a bounded number of points and says how many it left out, so group values by day, by
week, or top-N and send the groups. Dots appear only when a line has few enough points to count. The
figure is a picture, not a control: nothing on it is operated. The `maps` plugin draws maps. Guardrail rules name `chart-render`, so its name does not change.
