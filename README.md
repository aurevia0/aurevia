# Aurevia Capital

## Run locally
Requires Node.js 24+ (uses the built-in `node:sqlite` module).

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD='use-a-long-unique-password' node server.js
```

Open `http://localhost:3000/`. Set `DB` to choose a persistent SQLite database path and `PORT` to change the listening port.

## Administrator access
Set `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` of at least 12 characters in the server environment. The previous hard-coded administrator password has been removed. Do not commit production credentials or the SQLite database to source control.

## Balance management
The administrator account can view every registered user and post credit/debit adjustments. Every adjustment is stored as a ledger entry; user balances are calculated from those entries and the account history reflects the same ledger. A debit that would make the balance negative is rejected.

## Withdrawals and financial functionality
The Withdraw control opens a pre-addressed support email so a user can discuss a withdrawal. It does not initiate a payment or transfer. The balance ledger is an application record and does not establish that client funds are held, invested, or available for withdrawal. No payment processor, custody integration, trade execution, identity verification, or regulated investment service is implemented in this project. Keep those limitations clear in any presentation.

The public enquiry form uses FormSubmit and may require email activation.
