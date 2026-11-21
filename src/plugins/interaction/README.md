# interaction — asks you a question with choices, and waits for your answer

`ask-user` asks the person at the window one or more multiple-choice questions, and waits for the
answer. The question box covers the composer while it is open.

Each question shows its own words, the context that makes it answerable, and its options in two
columns: the left column names them, and the right pane says what the one under the cursor would do.
`allowMultiple` decides whether several options may be picked.

The list holds the keystrokes. Arrows move the cursor. On a single-choice question, Enter picks the
option under the cursor and answers. On a multi-choice question, Space checks the option under the
cursor and Enter moves to the next question with the checks it carries, so nothing is picked by a key
that only moves you along. Tab types an answer of your own, and `ctrl+g` attaches a note to the
choices. Escape cancels. The recommended option is listed first, and says so.

The reply repeats every option as a numbered list, with its line beside it. The box is transient, so
the reply is the record you can answer from later, after a cancel, after a close, or on a day when
you read the log from the top.

A cancelled question is not an answer. The agent is told it was cancelled and gets no selection, and
the numbered options stay in the log for you to answer from.

Questions come from the agent, and only the agent asks them. The app never asks one on its own, and a
question never answers itself.
