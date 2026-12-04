# Hugging Face login: steps for the owner (AI tree trial, task EA2c)

Why: the AI trial needs one model (DINOv3) that Meta locks behind a free account and a licence click. Claude Code cannot make the account or click the licence for you. You do both once, then log in on your Mac. This takes about 15 minutes. Nothing is downloaded in these steps except one tiny test file.

Never paste your token into the chat. You type it only into your own Terminal (step 4).

## Step 1. Make a free account

1. Open this page in your browser: https://huggingface.co/join
2. Enter an email address and a password. Click Next.
3. Enter a username. Accept the terms. Click Create Account.
4. Open your email. Click the link in the message from Hugging Face to verify the address.

## Step 2. Accept the DINOv3 licence

1. Log in at https://huggingface.co/login if you are not logged in.
2. Open this page: https://huggingface.co/facebook/dinov3-vitl16-pretrain-lvd1689m
3. Find the box that asks you to accept the licence terms.
4. Click the link to read the DINOv3 License. You may skip reading it. The project's notes on it are in docs/environment-art/AI_TRIAL.md.
5. Fill in the form: first name, last name, date of birth, country, affiliation. For affiliation, write "Individual" or "Independent".
6. Click Submit.
7. Wait for the page to change. It says "You have been granted access to this model". This is usually instant. If it says "pending", wait and reload. It can take a few hours.

## Step 3. Make an access token

1. Open this page: https://huggingface.co/settings/tokens
2. Click Create new token.
3. Choose the type Read.
4. Name it `poke-watch`. Click Create token.
5. Click the copy button next to the token. The page shows the token only once.

## Step 4. Log in on your Mac

Open the Terminal app. Run each command below, one at a time.

Install the Hugging Face tool:

```
python3 -m pip install -U huggingface_hub
```

Start the login:

```
hf auth login
```

When it asks for the token, paste it and press Enter. Nothing shows on the screen while you paste. This is normal.

When it asks "Add token as git credential?", type `n` and press Enter.

If the command `hf` is not found, run this instead:

```
python3 -m huggingface_hub.commands.huggingface_cli login
```

## Step 5. Check that it works

Show your account name:

```
hf auth whoami
```

The output must show your username.

Test the licence with one tiny file:

```
hf download facebook/dinov3-vitl16-pretrain-lvd1689m config.json
```

- If it prints a file path, everything works.
- If it prints "403" or "gated" or "access", step 2 is not finished. Open the model page from step 2 and check that it says access is granted.

## Step 6. Tell Claude Code

Write "logged in" in the chat. Claude Code then downloads the models (about 20 GB, outside the repository), runs the trial on the great tree and reports with a contact sheet for you to judge.

## Afterwards

To remove the login later, run:

```
hf auth logout
```

To delete the token itself, open https://huggingface.co/settings/tokens and click Revoke.
