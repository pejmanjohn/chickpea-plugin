# Chickpea

Chickpea gives your team AI teammates in Slack. Describe a chore that keeps landing on you, such as answering "did this order ship?" or chasing overdue invoices every Monday, and Chickpea sets up an Agent for it: a teammate with its own name and @handle. Until it joins a Channel, only you can message it. In a Channel, the people there can mention it, and once it is in a public Channel, any full member of your Slack workspace can message it directly. It keeps working when nobody has this chat open.

From here you can set up a new Agent, change an Agent you already have, connect it to the tools that hold the answers (such as Gmail, Notion, HubSpot or Stripe), have it do work on a schedule, and see which Agents need attention. Sign-ins and keys for those tools are completed on Chickpea's own setup page, never in this chat.

You sign in with Slack, and your role in Chickpea decides what you can change, the same as in Chickpea's Admin. Each Agent you create joins your Slack workspace under its @handle and posts a welcome in each public Channel it joins, and an Agent with a schedule posts on that schedule.

Chickpea needs a Slack workspace on a paid Slack plan (Pro, Business+ or Enterprise), because each Agent's @handle is a Slack user group. Someone allowed to add apps to the workspace adds Chickpea to it from chickpea.co and becomes its first Owner. Chickpea is opening to more workspaces over time, so yours may have to wait.

## Install

Claude Code:

```sh
claude plugin marketplace add pejmanjohn/chickpea-plugin
claude plugin install chickpea@chickpea
```

Codex:

```sh
codex plugin marketplace add pejmanjohn/chickpea-plugin
codex plugin add chickpea@chickpea
```

Antigravity:

```sh
agy plugin install https://github.com/pejmanjohn/chickpea-plugin/tree/main/plugins/chickpea
```

## Skills

- **get-started**: Set up your first Slack teammate.
- **scope-an-agent**: Agree on its job and test questions.
- **test-drive**: Practice it and fix its answers.
- **edit-agent**: Edit a Slack teammate you have.
- **connect-a-service**: Connect a tool to an Agent.
- **bring-my-servers**: Add MCP servers you already use.
- **schedule**: Have an Agent post on a schedule.
- **roll-out**: Share an Agent with your team.
- **check-on-my-agents**: See what needs attention.
- **research-my-work**: Propose an Agent from my projects.

Website: https://chickpea.co · Support: https://chickpea.co/contact · Privacy: https://chickpea.co/privacy · Terms: https://chickpea.co/terms
