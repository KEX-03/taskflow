# How TaskFlow works

A five-minute tour of the code: how a request travels through the server, how login works, how data is stored, and how the React app is organised. For step-by-step "add an endpoint" and "add a page" examples, see [Where things live](../CONTRIBUTING.md#6-where-things-live) in the contributing guide.

## The big picture

TaskFlow has three parts that talk over the network:

- **Client** (`client/`): a React app running in the browser. It shows the pages and sends requests to the API.
- **Server** (`server/`): an Express API. It checks who you are, applies the rules, and reads and writes the database.
- **Database**: MongoDB, which stores users and tasks.

The client and server only talk using **JSON over HTTP**, at URLs starting with `/api/v1`.

## Request flow

The server starts in [`server/src/server.js`](../server/src/server.js): it checks the required settings, connects to MongoDB and starts listening. The Express app itself lives in [`server/src/app.js`](../server/src/app.js), separately, so the automated tests can load it without starting a real server.

Every request to the server passes through the same steps, in the order they're set up in [`server/src/app.js`](../server/src/app.js):

```mermaid
flowchart LR
    B["Browser<br/>(React app)"] -->|"HTTP request<br/>PUT /api/v1/tasks/42"| M["Middleware<br/>security headers · logging · CORS · JSON body"]
    M --> R["Route<br/>routes/tasks.js"]
    R --> P{"protect<br/>valid token?"}
    P -->|no| E401["401 Unauthorized"]
    P -->|"yes: sets req.user"| C["Controller<br/>controllers/taskController.js"]
    C --> Mo["Model<br/>models/Task.js"]
    Mo <--> DB[("MongoDB")]
    C -->|"JSON response"| B
    C -.->|"if something throws"| EH["Error handler<br/>utils/errorHandler.js"]
    EH -.->|"400 / 500 JSON"| B
```

1. **Middleware** runs first for every request: `helmet` adds standard security headers to the response (like `X-Content-Type-Options: nosniff`), `morgan` logs it (in production with a compact format, and without the health checks), `cors` tells the browser which frontend origins may read the response (`FRONTEND_ORIGIN`, plus `FRONTEND_ORIGIN_PATTERN` for preview URLs), and `express.json()` turns the JSON body into `req.body`.
2. **Route** ([`routes/`](../server/src/routes)): matches the method and URL (like `PUT /tasks/:id`) and decides which functions run.
3. **`protect` middleware** ([`middleware/auth.js`](../server/src/middleware/auth.js)): on protected routes, checks the login token. If it's missing or invalid, the request stops here with **401**. If it's valid, it loads the user into `req.user`.
4. **Controller** ([`controllers/`](../server/src/controllers)): the actual logic. It validates input, talks to the model, and sends a JSON response like `{ "success": true, "task": { ... } }`.
5. **Model** ([`models/`](../server/src/models)): a Mongoose schema that defines the shape and rules of the data and reads and writes MongoDB.

**When something goes wrong:** every controller is wrapped in `asyncHandler`, which passes any error to the **error handler**. It turns Mongoose validation errors and duplicate emails into **400** responses, and anything else into a **500**. URLs that match no route get a **404** (`Route not found`).

## Authentication flow

TaskFlow uses **JSON Web Tokens (JWT)**: after you log in, the server gives the client a signed token, and the client sends it with every request to prove who it is. The server doesn't keep a list of logged-in users.

1. **Sign up or log in.** The client sends the email and password to `POST /auth/signup` or `POST /auth/login`.
   - On signup, the `User` model **hashes the password** with bcrypt before saving it, so the real password is never stored.
   - On login, the server compares the password with the stored hash.
2. **The server issues a token.** [`utils/token.js`](../server/src/utils/token.js) signs a JWT containing the user's id with `JWT_SECRET`. It expires after `JWT_EXPIRES_IN` (default 7 days). The response contains the `token` and the `user`.
3. **The client stores it.** [`AuthContext`](../client/src/context/AuthContext.jsx) saves the token in the browser's `localStorage` and keeps the user in React state.
4. **The Axios interceptor attaches it.** Before every request, [`utils/api.js`](../client/src/utils/api.js) adds the header `Authorization: Bearer <token>`.
5. **The server checks it.** `protect` verifies the token's signature and expiry, then loads the user from the database.
6. **The 401 handler clears it.** If any response is **401** (token expired, invalid, or the user was deleted), the Axios response interceptor removes the token from `localStorage` and calls the handler that `AuthContext` registers with `setUnauthorizedHandler`. That handler logs you out, sends you to `/login` and shows "Your session has expired. Please log in again." once, however many requests failed. Three cases are left alone: login and signup, where a 401 means wrong details and the form shows its own error; the `GET /me` check on startup (step 7); and a late 401 for a request sent with an older token, so it can't log out a session that started after it.
7. **Returning visits.** When the app starts, `AuthContext` calls `GET /me` with the saved token. If it works, you're logged in; if not, the token is cleared.
8. **Logout** simply deletes the token on the client. Because the server keeps no session, there's nothing to delete there; `POST /auth/logout` exists only so the client has a clean call to make.

## Data model

Two collections, defined in [`server/src/models/`](../server/src/models):

| **User** | | **Task** | |
|---|---|---|---|
| `name` | string, 2+ characters | `title` | string, required, up to 200 characters |
| `email` | string, unique, stored lowercase | `description` | string, up to 1000 characters |
| `password` | bcrypt hash, **never sent to the client** | `priority` | `low`, `medium` (default) or `high` |
| `bio` | string, up to 300 characters | `status` | `todo` (default), `in-progress` or `done` |
| `avatar` | image URL (optional) | `tags` | up to 5 lowercase tags, `[]` by default |
| `createdAt`, `updatedAt` | added automatically | `dueDate` | a date, or `null` (default) for none |
| | | `owner` | id of the **User** who created it |
| | | `createdAt`, `updatedAt` | added automatically |

**Ownership:** each task belongs to exactly one user through `owner`. Every task query in the controller includes `owner: req.user._id`, so **users can only see and change their own tasks**. Asking for someone else's task returns **404**, the same as a task that doesn't exist, so nobody can find out which task ids are in use. An index on `owner` + `createdAt` keeps "my newest tasks" queries fast.

The password is removed every time a user is turned into JSON (`toJSON` in `User.js`), so it can't leak into a response by accident.

## Client structure

```
client/src/
├── index.jsx          Starts React and renders <App />
├── App.jsx            Providers + all routes
├── pages/             Login, Signup, Dashboard, Tasks, Pomodoro (Focus Timer), Profile, NotFound
├── context/           AuthContext: user, token, login/signup/logout
│                      ThemeContext: dark or light theme, and the toggle
├── hooks/             usePomodoro: the Focus Timer's state, kept in step across tabs
├── components/
│   ├── Layout/        Sidebar, Topbar (small-screen menu), ProtectedRoute
│   └── Shared/        Toast (pop-up messages), Tooltip (labels for icon buttons), Spinner, Logo
└── utils/
    ├── api.js         Axios instance + token and 401 interceptors
    ├── dates.js       Due date display, and the past date / Overdue / Due today checks
    ├── pomodoro.js    Focus Timer rules: session lengths, what Start/Pause/Skip do, restoring a saved timer
    ├── pomodoroStore.js  Saves the timer in localStorage, one update at a time across tabs (Web Locks)
    ├── usePageTitle.js  Sets the browser tab title, like "Tasks — TaskFlow"
    └── validation.js  Form checks for signup and login
```

- **`App.jsx`** wraps everything in four providers: `BrowserRouter` (URLs), `ThemeProvider` (dark or light), `ToastProvider` (messages) and, inside it, `AuthProvider` (who is logged in), which needs the toasts for the session-expired message. Then it lists the routes:
  - `/login` and `/signup` use `AuthRoute`, which sends already logged-in users to the dashboard.
  - `/dashboard`, `/tasks`, `/pomodoro` and `/profile` use `ProtectedRoute`, which sends logged-out users to `/login`, and `DashLayout`, which adds the sidebar. On small screens, `DashLayout` shows a top bar instead, whose menu button opens the same sidebar as a drawer.
  - `/` redirects to `/login`. Any other URL shows the `NotFound` page ("Page not found"), with a button to the Dashboard or to Login, depending on whether you're logged in.
- **Pages** own their data: each one calls the API through `utils/api.js` when it loads and keeps the results in its own state (`useState`). There's no global data store besides the logged-in user.
- **Context** shares the logged-in user with every component through the `useAuth()` hook, and the theme through `useTheme()`. `useToast()` shows success and error messages.
- **Validation** happens twice: `utils/validation.js` gives instant feedback in forms, but **the server is the source of truth** and checks everything again, because anyone can call the API directly.
- **Styling** uses Tailwind CSS utility classes directly in the JSX. Theme colors and animations are defined in [`src/index.css`](../client/src/index.css). Backgrounds, borders and text use named colours (theme tokens) like `bg-surface-card`, `border-border-subtle` and `text-text-muted`. Always use these instead of `slate-*` or `text-white` classes (except white text on a solid coloured background, like a blue button), so the colours work in both themes.
- **Themes**: the dark values of the tokens are the default, and a `[data-theme="light"]` block in `index.css` gives them light values. A tiny script in [`index.html`](../client/index.html) sets `data-theme` on `<html>` before React starts, from the choice saved in `localStorage` (`theme`) or, on a first visit, from the system setting (`prefers-color-scheme`), so the page never flashes the wrong theme. It also sets the browser bar colour on phones (`<meta name="theme-color">`) to match the top bar. `ThemeContext` then keeps both in sync, and the toggle in the sidebar is the only thing that saves a choice.

In production, the client is a static site on Vercel, and [`client/vercel.json`](../client/vercel.json) sends every URL to `index.html` so React Router can show the right page. See the [deployment guide](DEPLOYMENT.md) for how the three parts are hosted.

## Automated tests

The server's tests are in [`server/test/`](../server/test) and use Node's built-in test runner (`node --test`). There are unit tests for the helpers and integration tests for the task API, which send real HTTP requests to the app. The integration tests use a separate `taskflow_test` database on your local MongoDB and delete it when they finish.

The Focus Timer's tests are in [`client/test/`](../client/test) and use the same test runner. They cover the timer rules in `utils/pomodoro.js` and the saving and cross-tab logic in `utils/pomodoroStore.js` with a fake clock, storage and locks, so they need no browser or database. `npm test` in `client/` runs them, and the root `npm test` runs them along with the rest. `pomodoroHook.browser.html` is a manual check of the real hook in a browser: open `/test/pomodoroHook.browser.html` on the client dev server (`npm run dev:client`).
