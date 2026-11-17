# LMS quiz scheduling

The Express API enforces quiz class assignment, start/end dates, server-timed
attempts, grading, and one successful student submission. The attempt timer
starts on the first authenticated start request and cannot be reset by repeating
that request; submissions use server time rather than the client's reported
elapsed time. Correct answers and explanations are released only after the
quiz's latest deadline and a successful student submission.
The API allows a five-second submission-arrival grace for network transit;
the recorded duration is still capped at the server-assigned time limit.

The API also checks for expired quizzes at startup
and every 60 seconds, creating a current zero-mark result for each approved
student in the quiz's currently assigned class who has not submitted. Attempts
are recorded transactionally; repeated scheduler runs do not duplicate results.
If an administrator extends a deadline, the scheduler uses the latest saved
deadline and a prior automatic zero does not prevent an attempt during the
extended window.

Run the API as a continuously running process with `npm run server` and
configure its Firebase Admin credentials as for the existing API. The
scheduler is an in-process timer, not a Firebase scheduled function or Cloud
Scheduler job; deployments that sleep, scale to zero, or stop the API will not
process deadlines while stopped. On restart, the startup sweep catches up
expired quizzes. The server-only `quiz_attempt_locks` collection must remain
unavailable to client accounts; the Firestore rules deny client access.

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
