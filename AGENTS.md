# AGENTS.md

## Leave the screens rig alone

The person owns the screens rig. It draws the pictures the README shows, and it decides which ones exist.

An agent never runs it. The rig lives in `screens/`, its pictures live in `docs/screens/`, and the `screens` script in package.json starts it. Do not run that script, do not run `bun test` over `screens/`, and do not add or delete a frame there.

A change to a fixture, a tool description or README prose can leave a picture out of date. The agent names the picture in its reply and stops there. The person re-shoots it.

## Run only the tests you touched

The test files under `test/` and under each plugin's `test/` folder are separate from the rig. An agent runs the files its change touched, and only after the change is finished.
