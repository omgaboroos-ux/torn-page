# Torn Page

**Try it: https://torn-page.amplify.app** (the demo needs no account)

A corner shop's credit notebook. A stranger can clear a page without learning whose it is, and the customer never learns who paid. Arabic and English.

In Jordan and Turkey, people do this by hand: somebody walks into a grocery, pays a page of the debt notebook and leaves. Torn Page lets any shop do it. **No money goes through the app.** The giver pays the shopkeeper in the shop, in cash.

## Why the database says no

The screens do not hide the names. Postgres refuses to hand them over: row level security, column grants, and a few functions that return only what each person may know. See [`migrations/`](migrations).

| | sees | cannot get |
|---|---|---|
| Giver (no account) | a whole amount, kinds of goods | names, notes, dates, anything when fewer than five pages are open |
| Customer (one private link) | their own page | who paid, when, the giver's word |
| Shopkeeper (account) | the notebook | givers' promises, the customer's secret |

Two more rules live there too. A line counts for givers only after the customer has agreed to it, so nobody can invent a debt. And the shopkeeper's link for a customer works once: the phone that opens it gets a new secret the shopkeeper never sees.

**What it cannot do:** the shopkeeper meets the giver at the counter and knows his customers. In a very small neighbourhood an amount can still hint at somebody. That is why amounts are whole and five pages must be open.

## Try to break it

The demo runs the same migration in a Postgres inside your browser tab ([PGlite](https://pglite.dev)). Open the tab **Nosy** and ask it anything.

    npm install
    npm test        # 11 tests that try to find out who
    npm run dev     # the demo, no backend needed

With the AWS CLI and Docker, `aws amplifygen3 local run` starts the real backend too. `aws amplifygen3 deploy` puts it online.

## How it was built

With the **Amplify skill of the Agent Toolkit for AWS**, in this order: a SQL migration for the whole backend, `aws amplifygen3 db query` and `db lint` to check it, `aws amplifygen3 deploy` to a preview, `tests/live.mjs` against that preview, then production. [`amplify.jsonc`](amplify.jsonc) is the whole configuration.

It runs on the Amplify Gen 3 free plan. The demo costs nothing at all, because its database lives in the visitor's browser.

React, Vite and PGlite. Written with AI (Claude). The demo shop and its people are invented. MIT licence. Fonts: Aref Ruqaa and Alexandria (SIL Open Font License).

Made for the AWS Amplify Your Ideas competition.
