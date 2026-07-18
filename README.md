# MODULE 01: IAM-Engine (Identity, Access Management & RBAC)

## 1. System Overview
The IAM-Engine operates as the foundational security layer and primary identity gateway for the broader distributed application architecture. Designed as a standalone microservice, it is entirely responsible for credential validation, identity federation, cryptographic token generation, and access control enforcement. 

By decoupling authentication from downstream operational services, this engine ensures a highly secure, stateless environment. Downstream microservices are relieved of the burden of querying the database for user verification; instead, they rely entirely on the mathematically verified JSON Web Tokens (JWT) issued by this module. The engine is built with a defensive posture, actively mitigating automated registration attacks and enforcing strict boundaries between standard users and system administrators.

## 2. Core Capabilities
This module implements several enterprise-grade security protocols:

* **Role-Based Access Control (RBAC):** The system enforces strict segregation of privileges. An integrated middleware verifies the encapsulated role within the user's JWT before granting access to protected endpoints, ensuring standard users cannot access administrative domains.
* **Stateless Token Architecture:** Upon successful authentication, the engine issues a signed JWT. This token contains encrypted user metadata and role assignments, allowing the system to verify active sessions instantaneously without requiring continuous database read operations.
* **Social Identity Federation:** The engine supports Google OAuth 2.0 via Passport.js. This allows users to bypass traditional password creation, delegating the identity verification handshake to Google's secure servers and mapping the returned profile to the internal database.
* **Automated Bot Mitigation:** A dedicated middleware integrates Google reCAPTCHA v2/v3 to protect public-facing registration routes. The engine intercepts registration payloads, verifies the client's CAPTCHA token against Google's API, and drops fraudulent or automated requests before they can impact the database.
* **Cryptographic Credential Storage:** Utilizing the bcrypt library, all internal passwords undergo rigorous hashing and salting before database insertion. Plaintext credentials are never stored or exposed in logs.

## 3. Technology Stack
The module is built on a modern JavaScript and SQL foundation:
* **Runtime Environment:** Node.js
* **Web Framework:** Express.js
* **Relational Database:** PostgreSQL (interfaced via the `pg` library)
* **Authentication Core:** Passport.js, jsonwebtoken (JWT)
* **Security & Cryptography:** bcrypt (hashing), dotenv (environment management)

## 4. Development & Testing Environment
The development lifecycle of this module utilized specific tooling to ensure rigorous testing and deployment standards:
* **Terminal Operations:** Git Bash was utilized as the primary command-line interface for process execution, environment variable injection, and version control management. 
* **API Testing & Verification:** Bruno (an open-source API client) was used extensively to simulate frontend client behavior. Bruno was configured to execute POST/GET requests, manage JSON payloads, and inject Bearer Tokens into HTTP headers to test the structural integrity of the `protect` and `authorize` middleware layers.
* **Process Management:** Nodemon was employed for continuous local deployment, allowing immediate verification of code modifications during development.

## 5. Architecture & Data Flow
<table width="100%">
  <tr>
    <td width="60%" valign="top">
      <h2>System Architecture & Workflow</h2>
      <p>
        The IAM-Engine utilizes a highly modular architecture specifically designed for stateless token verification. The core data flow processes client requests through a series of rigorous security checkpoints, ultimately determining access rights to protected backend endpoints.
      </p>
      <p>
        At the perimeter, the routing engine acts as the initial triage point, sorting incoming requests into their respective authentication pipelines. 
      </p>
      <p>
        During the <strong>Registration Flow</strong>, incoming network requests are strictly guarded by the <code>reCAPTCHA Shield</code> middleware. This layer enforces human verification mechanisms before any user payload is processed or inserted into the PostgreSQL database. This proactive defense effectively neutralizes automated bot attacks, rate-limits malicious spam, and preserves the integrity of the user tables.
      </p>
      <p>
        The <strong>Login Flow</strong> manages authentication via standard password credentials or federated identity. When utilizing social identity, this path executes a secure credential handshake with Google's OAuth servers. Once the user's identity is authenticated, the system queries the database and issues a mathematically secure JSON Web Token (JWT). Because the engine operates on a stateless architecture, this token encapsulates all necessary authorization data, completely eliminating the need for server-side session memory.
      </p>
      <p>
        All authenticated interactions ultimately converge at the <strong>Authorization Phase</strong>. Every protected route in the network is shielded by two sequential middleware checkpoints. First, the <code>Protect Middleware</code> validates the JWT's cryptographic signature and expiration timeline. Second, the <code>RBAC (Role-Based Access Control) Middleware</code> evaluates the token's embedded role to enforce strict administrative access controls, ensuring that standard users cannot breach elevated clearance levels.
      </p>
    </td>
    <td width="40%" valign="top" align="center">
      <img src="./flow.png" alt="Data Flow Diagram" width="350" height="auto" />
      <br><br>
      <i><strong>Fig 1:</strong> Core data flow from client request to protected endpoint authorization.</i>
    </td>
  </tr>
</table>

## 6. Database Schema & Architecture
The engine relies on a lightweight, high-performance PostgreSQL database. Upon initialization, the server executes a connection pool handshake and automatically verifies the existence of the required schema.

The system is designed to handle both traditional credential-based users and OAuth-federated users seamlessly. Therefore, specific columns like `password` and `google_id` are dynamically handled based on the authentication vector.

**Table Structure: `users`**

| Column Name | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | SERIAL | PRIMARY KEY | Unique numerical identifier used for relational mapping across future databases. |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL | The primary point of contact and standard login identifier. |
| `password` | VARCHAR(255) | NULLABLE | The cryptographically hashed password. Left null for users originating from Google OAuth. |
| `google_id` | VARCHAR(255) | UNIQUE, NULLABLE | The federated identity string provided by Google. Left null for standard email/password users. |
| `role` | VARCHAR(50) | DEFAULT 'user' | The authorization tier of the account. Defaults to 'user'. Can be elevated to 'admin'. |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | The exact server timestamp of the initial account creation. |

## 7. Setup & Installation Sequence

The following procedural steps detail the local environment setup required to boot the IAM-Engine.

**Step 1: Prerequisite Verification**
Ensure Node.js (v18+) is installed and a local or remote PostgreSQL instance is actively running and accepting connections.

**Step 2: Environment Variable Configuration**
The application requires sensitive configuration data to boot. Create a `.env` file in the root directory. *Note: The `.env` file is explicitly ignored by version control via `.gitignore` to prevent secret leakage.*

Reference the structure below (also provided in `.env.example`):
```text
PORT=5001
DATABASE_URL=postgresql://[user]:[password]@localhost:5432/[database_name]
JWT_SECRET=[secure_cryptographic_secret_string]
GOOGLE_CLIENT_ID=[your_google_cloud_client_id]
GOOGLE_CLIENT_SECRET=[your_google_cloud_client_secret]
RECAPTCHA_SECRET_KEY=[your_recaptcha_verification_secret]
```

**Step 3: Dependency Installation**
Execute the following command in Git Bash to resolve and download all required packages detailed in `package.json`:
```bash
npm install
```

**Step 4: Engine Initialization**
Start the development server. The Node process will attempt to connect to the PostgreSQL database, verify table structures, and expose the designated port.
```bash
npm run dev
```

## 8. API Interface Contract
The following endpoints represent the exposed communication layers of the IAM-Engine.

### 8.1 Public Routes (Unrestricted)
* **`POST /api/auth/register`**
  * *Purpose:* Creates a new user record.
  * *Required Payload:* `email`, `password`, `captchaToken`
  * *Security:* Guarded by reCAPTCHA middleware.
* **`POST /api/auth/login`**
  * *Purpose:* Validates credentials and returns a signed JWT.
  * *Required Payload:* `email`, `password`
* **`GET /api/auth/google`**
  * *Purpose:* Initiates the Google OAuth 2.0 redirect flow.
* **`GET /api/auth/google/callback`**
  * *Purpose:* The designated return route for Google's servers to deliver profile data and issue a JWT.

### 8.2 Protected Routes (Restricted Access)
* **`GET /api/auth/admin-dashboard`**
  * *Purpose:* Highly restricted endpoint to verify administrative data access.
  * *Required Header:* `Authorization: Bearer <token>`
  * *Clearance Level:* `admin` (Guarded by RBAC middleware).

### 8.3 Development Routes (Utility)
* **`POST /api/auth/make-admin`**
  * *Purpose:* Local testing endpoint to bypass manual SQL database updates and instantly elevate a standard user to an admin role.
  * *Required Payload:* `email`
