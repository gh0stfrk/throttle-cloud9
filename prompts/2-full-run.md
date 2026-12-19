Read docs/DESIGN.md again, then build the complete run with rough art: attract, mode choice, start lights, ride, finish, score screen, back to attract.

Follow the Rules section for reaction time, false starts, crashes and checkpoints, boost, ranking and the 60 s limit. Everything must work with only the controller.

Design the real course now. It should open gently, put its first jump early, and get harder towards the end. Every checkpoint must be a fair place to restart from standing still. A beginner holding the throttle in Rookie should usually reach the finish.

Each new run must start from a completely fresh state. Add tests for ranking, the time limit, false starts and checkpoint restarts, and one that plays 200 short runs in a row and checks that nothing carries over.

Skip the ghost, saved leaderboard and final art for now.
