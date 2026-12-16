# TaskFlow

**A clean, beginner-friendly full-stack task manager built with MongoDB, Express, React and Node, made for learning and first open-source contributions.**

[![CI](https://github.com/KEX-03/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/KEX-03/taskflow/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Good first issues](https://img.shields.io/github/issues/KEX-03/taskflow/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/KEX-03/taskflow/labels/good%20first%20issue)
[![Live demo](https://img.shields.io/badge/demo-live-success.svg)](https://taskflow-plum-one.vercel.app)

![Short demo of TaskFlow: logging in and managing tasks](docs/images/demo.gif)

## Live demo

**👉 [taskflow-plum-one.vercel.app](https://taskflow-plum-one.vercel.app)**: sign up with any email (it doesn't need to be real) and try it out.

> ⏳ **The first load can take up to a minute.** The API runs on a free hosting plan that goes to sleep when nobody is using it, and waking up takes a moment. After that it's fast.

## Features

- **Sign up and log in** with secure password hashing and JWT (token-based) authentication
- **Dashboard** with task counts by status and your most recent tasks
- **Tasks**: create, edit and delete, with optional due dates (overdue tasks are highlighted) and tags, search and filters by priority, status and tag
- **Focus Timer**: Pomodoro sessions of 25 minutes with 5-minute breaks and a 15-minute break after every fourth session, optionally linked to a task, and kept when you reload the page
- **Profile**: update your name, bio and avatar, and change your password
- **Dark and light themes**: switch in the sidebar, or let TaskFlow follow your system setting
- **Works on phones**: on small screens, the sidebar becomes a menu
- **Protected pages**: logged-out visitors are sent to the login page
- **Each user only sees their own tasks**, enforced by the API
- **Clean, readable code** split into small files, with a [contributing guide](CONTRIBUTING.md) that explains where everything lives

<details>
<summary><b>More screenshots</b></summary>

**Dashboard**

![Dashboard showing task statistics and recent tasks](docs/images/dashboard.png)

| Tasks | New task |
|-------|----------|
| ![Task list with status and priority badges](docs/images/tasks.png) | ![New task dialog](docs/images/task-form.png) |

| Login | Profile |
|-------|---------|
| ![Login page](docs/images/login.png) | ![Profile page](docs/images/profile.png) |

</details>

## Tech stack

| Part | Technology |
|------|------------|
| Frontend | [React 18](https://react.dev), [React Router 7](https://reactrouter.com), [Tailwind CSS 4](https://tailwindcss.com), [Axios](https://axios-http.com), built with [Vite](https://vite.dev) |
| Backend | [Node.js](https://nodejs.org), [Express 4](https://expressjs.com) |
| Database | [MongoDB](https://www.mongodb.com) with [Mongoose](https://mongoosejs.com) |
| Auth | JSON Web Tokens ([jsonwebtoken](https://github.com/auth0/node-jsonwebtoken)), password hashing with [bcryptjs](https://github.com/dcodeIO/bcrypt.js) |
| Hosting (demo) | [Vercel](https://vercel.com) (frontend), [Render](https://render.com) (API), [MongoDB Atlas](https://www.mongodb.com/atlas) (database) |

## Quick start

### 1. What you need

- [Node.js](https://nodejs.org) **22.12 or newer** (24 recommended). Check with `node --version`.
- [Git](https://git-scm.com)
- **MongoDB**, either one of:
  - **Local:** install [MongoDB Community Server](https://www.mongodb.com/try/download/community). Nothing else to configure.
  - **Cloud (free):** create a cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) and copy its connection string (see [step 1 of the deployment guide](docs/DEPLOYMENT.md#1-database-mongodb-atlas)).

### 2. Clone and install

```bash
git clone https://github.com/KEX-03/taskflow.git
cd taskflow
npm run install:all
```

Planning to contribute? [Fork the repository](https://github.com/KEX-03/taskflow/fork) first and clone your fork instead (see [CONTRIBUTING.md](CONTRIBUTING.md#fork-and-clone)).

### 3. Create your settings files

```bash
# macOS / Linux / Git Bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

```powershell
# Windows PowerShell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

The defaults work with a **local MongoDB**. Using **Atlas**? Open `server/.env` and replace `MONGO_URI` with your connection string. Every setting is explained in the `.env.example` files.

### 4. Run it

```bash
npm run dev
```

This starts both parts together:

- **API** at http://localhost:5000 (health check: http://localhost:5000/api/v1/health)
- **App** at **http://localhost:3000**: open it and sign up for an account

| Command (from the repository root) | What it does |
|------------------------------------|--------------|
| `npm run install:all` | Install dependencies for the root, server and client |
| `npm run dev` | Start the API and the app together |
| `npm run dev:server` | Start only the API |
| `npm run dev:client` | Start only the app |
| `npm run build` | Build the app for production (into `client/dist/`) |
| `npm test` | Run the automated tests (the backend, the Focus Timer and the release and merge scripts) |
| `npm run lint` | Check the code for likely bugs with ESLint |
| `npm run seed` | Populate the database with a demo user and sample tasks (use `npm run seed -- --allow-remote` for remote databases) |

**Running the tests:** the API tests need MongoDB running locally, the same as `npm run dev`. They use a separate `taskflow_test` database and delete it when they finish, so your own data is never touched.

**Something not working?** The server prints a `❌` message explaining what's wrong, for example a missing setting or MongoDB not running.

## Project structure

```
taskflow/
├── server/                  Express REST API
│   ├── src/
│   │   ├── server.js        Entry point: connects to MongoDB and starts the server
│   │   ├── app.js           The Express app: middleware and routes
│   │   ├── config/          MongoDB connection
│   │   ├── models/          Mongoose schemas (User, Task)
│   │   ├── controllers/     Request handlers: the logic for each endpoint
│   │   ├── routes/          Maps URLs to controllers
│   │   ├── middleware/      `protect`: checks the login token
│   │   └── utils/           Helpers for tokens, errors and query parsing
│   ├── test/                Automated tests for the helpers and the task API
│   └── .env.example         Server settings, explained
├── client/                  React app (Vite)
│   ├── src/
│   │   ├── App.jsx          All page routes
│   │   ├── pages/           One file per page (Login, Dashboard, Tasks, ...)
│   │   ├── components/      Shared UI (Sidebar, Toast, Spinner, ...)
│   │   ├── context/         AuthContext (who is logged in), ThemeContext (dark/light)
│   │   └── utils/           Axios API client, form validation, date helpers
│   ├── vercel.json          Lets Vercel serve every page route
│   └── .env.example         Client settings, explained
├── docs/                    Architecture overview, deployment guide and images
├── postman_collection.json  Ready-made API requests for Postman
└── package.json             Helper scripts to run everything from the root
```

**New to the code?** [How TaskFlow works](docs/ARCHITECTURE.md) is a five-minute tour of the request flow, login, data model and React app.

## API overview

All endpoints start with `/api/v1`. Endpoints marked 🔒 need a login token in the header: `Authorization: Bearer <token>`. You get a token from signup or login. For full request and response examples, query parameters, and error schemas, see the [API Reference](docs/API.md).

| Method | Endpoint | | Description |
|--------|----------|---|-------------|
| `POST` | `/auth/signup` | | Create an account, returns a token |
| `POST` | `/auth/login` | | Log in, returns a token |
| `POST` | `/auth/logout` | 🔒 | Log out (the app deletes its token) |
| `GET` | `/me` | 🔒 | Get your profile |
| `PUT` | `/me` | 🔒 | Update your profile or password |
| `GET` | `/tasks` | 🔒 | List your tasks. Optional: `?search=`, `?status=`, `?priority=`, `?tag=`, `?page=`, `?limit=`, `?sort=` (`newest` by default, `oldest`, `priority` - high to low, then newest first, `title` - A-Z). Invalid sort values fall back to `newest`. |
| `POST` | `/tasks` | 🔒 | Create a task |
| `GET` | `/tasks/:id` | 🔒 | Get one task |
| `PUT` | `/tasks/:id` | 🔒 | Update a task |
| `DELETE` | `/tasks/:id` | 🔒 | Delete a task |
| `GET` | `/health` | | Check that the API is running |

Login allows 10 failed attempts and signup 10 requests per 15 minutes per IP address. After that, they return `429 Too Many Requests`.

**Try it in Postman:** import [`postman_collection.json`](postman_collection.json). After you run *Signup* or *Login*, the token is saved and used by every other request automatically.

Every response includes standard security headers, like `X-Content-Type-Options: nosniff` and `X-Frame-Options`, set by [Helmet](https://helmetjs.github.io/).

## Deployment

TaskFlow runs on free plans of MongoDB Atlas, Render and Vercel. The [deployment guide](docs/DEPLOYMENT.md) walks through every setting and environment variable.

## Contributing

Contributions of all sizes are welcome, especially from **first-time contributors**! 🎉

1. Pick an issue labelled [**good first issue**](https://github.com/KEX-03/taskflow/labels/good%20first%20issue) and comment that you'd like to work on it. These are reserved for people making their first few open-source contributions. If you've done several already, pick a [**help wanted**](https://github.com/KEX-03/taskflow/labels/help%20wanted) issue instead.
2. Follow the [contributing guide](CONTRIBUTING.md): it covers setup, branches, commit messages, testing and opening a pull request, step by step.
3. Give your pull request a [Conventional Commits](https://www.conventionalcommits.org) title and fill in "What does this PR do?": approved pull requests are merged automatically, and those become the commit on `main`.
4. Questions? Ask in [Discussions](https://github.com/KEX-03/taskflow/discussions).

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md). Found a security problem? See [SECURITY.md](SECURITY.md). Changes are listed in the [changelog](CHANGELOG.md).

If TaskFlow helped you learn something or you enjoyed contributing, a ⭐ on the repo helps other first-time contributors find it.

## License

[MIT](LICENSE) © 2026 KEX-03
