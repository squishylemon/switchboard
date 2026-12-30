# The office

How the studio works, in detail. The [README](../README.md#run-a-studio) has the short version. Switchboard Lite doesn’t have it.

The building button at the top of a session opens its studio. The first time, you name it and hire your first team.

Each project has its own studio, and so does each session without a project. To use one for everything, choose **One for everything** under **Settings → General → Offices**. Switching keeps every studio.

## The team

**Everybody has one main skill:** programming, interfaces, 2D art, 3D art, game design, writing, sound, testing, research, builds, data, security, marketing or support. Each worker is a Claude Code agent with their own model and effort level if you like. Claude is the manager: it looks for a useful job for everybody whose skill fits what you send from this view, and checks the reports. The jobs are small and each has its own files, which keeps the tokens per person low. A small request stays with one person, and whoever has no fitting job stays free. When it tries to edit files or run commands itself, Switchboard tells it to hand that out instead.

A session you wrote to from the office stays with the studio when you look at it as a conversation. The **Studio** button under the message box takes it away again.

## What you see is what they do

- Monitors show the files, commands and pages somebody has open. Between two steps, and on a second monitor, you see a made-up program that suits their skill, such as a canvas for the 2D artist. When nobody uses them, they show a lock screen that suits their owner.
- Thoughts are written on paper that stacks up on the desk. Click the stack to read them.
- Click a worker for their current job, their earlier ones, what they cost, and how hungry, thirsty or overworked they are.
- The job board has a card for each job that's going on, up to 15. Somebody puts the finished ones in the drawer under it, and turns the board over when there's a new award on its back. Click the board or the drawer for more.
- Without work they get a coffee, play, chat or wander about. Outside working hours they drive home, and they come back when there's a job. Zoom out to see the road and the parking spaces.
- They design their own desk, from the monitors to the mouse mat, and save up for it piece by piece. After that they save for a better car.
- **Files** shows what the team changed and who did it. Files changed by a command count for whoever ran it, when that's certain. When several people's commands ran at once, it says **Claude's team** with the possible names, and when only something long or in the background ran, **While a command ran**, because it could have been you. Neither counts as anybody's work. Other files have no author, and files that usually hold passwords or keys aren't shown.
- **Chat** opens Hallway, the team's chat, on your own computer. **Files**, **Requests**, **Studio** and **Jobs** are there too. Read what they tell Claude, and answer its questions there. Everybody has a portfolio.
- The list on the left has the whole team. From seven people on, it's in groups: who waits for you, who's working and who's free. The arrow at the top folds it down to the faces.
- Click a network cable to see what its owner uses the network for, or the rack to see every port. The rack grows with your team. Its lights follow the tools and commands the agents use, not all the traffic on your network.

## Feedback

It reaches the agent. Applaud and it carries on that way. Criticise, say what should change, and it changes course. During a job your words arrive at the agent's next step. Afterwards they stay in the worker's file and come with every new job, and you can have a finished job fixed right away.

## Token use and ideas from designers

Under **Studio → Token use** you choose how much the team may use, in six levels: **Bare minimum**, **Thrifty**, **Balanced**, **Thorough**, **Generous** and **No limit**. A level sets how many people work at once, how much is tested and who checks it. The lowest two also lower the effort. **Balanced** is the default.

**Automatic** compares how much of your 5-hour and weekly limits is used with how much of their time is gone. It shows what it chose and why, and never goes above the level you allow.

At every level, each job goes to the person skilled for it, and nothing you asked for is left out to save tokens.

When a request leaves something open, a designer looks at it before the work starts and suggests up to three changes with reasons. Tick what should go in, or choose **As I said it**. The work waits for your answer. Under **Studio → Ideas from designers** you can let recommended ideas go in without a question, or switch them off. You're still asked about large changes, costs, accounts and anything beyond your request. The two lowest levels leave these ideas out.

## The firewall and the router

The network rack has a firewall, a router and a UPS. Click one, or go to it with Tab. The UPS is only for the looks and shows nothing about your computer's power.

- **The firewall** shows which programs on this computer wait for connections, who can reach them, and what Claude started. It only looks: it never changes your computer's firewall and never sends the list anywhere. **Stop** ends a server that Claude started, after asking you. It can't stop other programs.
- **The router** says where the team may go: **Everything**, **Only allowed sites** or **No internet**. It counts for one studio, and a single employee can have a stricter rule. It keeps the list of allowed sites and shows what was refused, with **Allow** beside it.

**What the router can't do.** Switchboard refuses web tools, connectors and commands it recognises. A command can still find a way around this. It's a rule for Claude, not a lock.

- A rule for one employee holds back less than one for the whole studio, because Switchboard only checks what they're about to do.
- If a session is running when you turn away from **Everything**, only part of the rule counts until your next message. The router names these sessions.
- Claude itself still needs its connection, also with **No internet**.
- If a rule can't be applied, Claude doesn't start, and Switchboard says why.
- Printers, routers and other computers in your home network have a switch of their own. It's off under **Only allowed sites**.

## Auto or Manual

On Auto your character carries in the tokens, hands out the pay and enjoys the office. On Manual you do it: walk with WASD or a click, and press E to use things.

## The money

It's a game played with real numbers. It never holds up a prompt.

- **Income** is the tokens the studio's sessions use, Claude and the team together. A van brings them on payday, which is every 5 minutes unless you choose another time.
- **Wages** are a salary that you agree on when you hire somebody. It's for 24 hours in which pay runs, and each payday pays for what ran since the last one: with a payday every 5 minutes, that's 5 minutes' worth at most. It's the same day and night. People ask for a raise when they earn too little for their work, and fair ones can be [accepted by themselves](#raises-hiring-and-letting-go-by-themselves). Claude's own pay and the rent are bills, and count by the same rule. To set Claude's salary, click Claude, then **Pay**. Claude saves part of it and buys things for the desk alone, and once in a while a car.
- **Pay and rent only run while somebody works**: Claude or an agent in one of the studio's sessions, in the background and in work that starts by itself too. They run on for 10 minutes after that, or for up to 30 while a command that Claude started is still running in the background. So a server that's left running doesn't use up an idle studio's money. While everybody waits for a usage limit or for your answer, when nobody has anything to do, and while Switchboard is closed or the computer sleeps, nothing is added. What the studio already owes stays, and is paid on the next payday. The books say whether pay runs right now, and why. Nobody suffers from a pause: people don't ask for a raise, get notice or lose their good mood because of it.
- **Working hours** are up to you. They decide when people come in and go home. Work outside them is never held up, and they don't change anybody's pay.
- **Debt** is what you owe your people, for bills and to the bank. When the safe can't cover a payday, the bank lends the rest, up to 8 days of pay and rent. The debt is paid back before the studio buys anything.
- **A starting loan** pays for more people at the beginning: 1, 2 or 3, on top of the first, who is free. A new studio with an empty safe gets 75k, 150k or 375k. That's what hiring them costs, with a desk if one is missing, and 25k each for their first pay. Take it when you open the studio, or later under **Hire**, as long as the studio is in the garage, owes the bank nothing and can't pay for them itself. Each studio gets one. You pay back 10% more than you got, and that amount never grows. On each payday a tenth of the income goes back, only from what's left after wages and rent, and never more than a tenth of what's in the safe. Without income nothing goes back. It isn't part of the debt above, so you can spend everything in the safe meanwhile. The books show what's left, and you can pay it all back early there.
- **The currency** is only a sign. Choose it under **Settings → General → Units, time and money**. The amounts stay the same.
- **Spend it** on furniture, on walls and floors, a desk and a car for yourself, pets, more people, or a bigger building: from a garage for 4 people to headquarters for 18.

## Raises, hiring and letting go by themselves

Under **Studio → By itself** you choose what may happen without you. Fixed rules decide, not Claude, and every decision is in the books with its reason. In a new studio, fair raises are accepted, hiring is only suggested, and nobody is let go. In a studio from before 0.5.0, all three are off until you choose.

- **Raises** are accepted up to 10% above what's fair, once in 7 days, and only if the safe still covers 14 days of pay and rent. Anything higher comes to you.
- **Hiring** happens when a skill was missing for 3 jobs in 14 days, or when everybody who has it is often busy. It's at most one person a day and two a week, up to a number you set, and the safe has to cover 14 days here too. You can undo such a hire for 7 days. A marketer or a support specialist is never hired this way.
- **Letting go** is for somebody without a job for 20 working days, or for when the studio is deep in debt. A working day is one on which the studio finished a job. They get notice of 24 opening hours in which pay runs, and **Keep** or a new job ends it. The last one with a skill always stays, and so does anybody you marked **Stays**.
- **Former colleagues** can be asked back for 60 days, under **Hire**. They bring their record, friendships, desk design and car. That's also true when you let them go yourself.

## The shop

It's under **Build**. Besides the classics, from a coffee machine to a dinosaur skeleton, it has 1,842 things in 25 styles. Search it for something like "gothic chair", choose one style for everything, or show only what you can afford, what fits, what you own or your favourites.

- **Restyle** new furniture where it stands. A dearer style costs the difference, and a cheaper one brings back 70% of it. Eight different things in one style earn a plaque for the wall.
- **Outside**, benches, hot tubs and fire pits go in the garden, and carports and charging points in the car park. A bay sign keeps a parking space for somebody.
- **Building** has the wallpaper and floors, the sign, eight house fronts and three upgrades for the car park. **Photo** takes a picture of the studio.
- **Pets** has cats, dogs, rabbits, tortoises, ducks and robot pups. You can also name the cat that already lives there. Pat them, and they grow fond of you. They need nothing.

**The dealer** has ten more cars since 0.5.0, up to a Lunar Buggy for 10M. The workshop has paint, wheels, wood panels, a surfboard for the roof and a number plate you write yourself. You only see what fits your car.

## Auto decorate

It finds a new layout for the whole office and makes places out of it: to read, eat, play, meet or sit by the fire. Click **Auto decorate…** under **Build** and choose how much new décor may cost, and its style and the kind of room if you like, such as a library or a greenhouse. It can also do the garden and the wallpaper and floor. Tick **Leave everything I have where it is** to only add new things. You see the layout in the office first, and nothing moves until you agree. Each layout gets a score for looks. If nothing better is found, it says so. Then the movers, Heave & Niece, come with their van. **Undo auto decorate…** brings back the old layout and the price of the new décor, until you auto decorate again or move to a bigger building.

## Life in the office

Now and then somebody spills a drink, leaves a cup or drops some crumbs. Tidy people clean it at once, and after 20 minutes whoever is free does it. There are breaks at a screen, birthdays with a cake, wet footprints when it rains, and plants that grow with the weeks. The videos and streams they watch are made up. A job always comes first.

You can hire a **janitor** under **Hire**. They mop, empty the bins and water the plants. They cost $40k of play money a day, need no desk, never get a job and use no tokens.

Choose **Lively**, **Calm** (no spills, fewer screens) or **Off** under **Studio → Life in the office**.

## The seasons

They follow your computer's date and cost nothing. Under **Studio** in the office, you can also choose one yourself: always Christmas, Halloween or Easter, or none. You can switch off the snow, too. That goes for all studios on this computer.

- **Christmas**, 1 December to 6 January: it snows, and you can buy presents for your team and for Claude. Click one under the tree to hand it over, or to open one of yours.
- **Halloween**, 15 October to 1 November: children come to the door, mostly in the evening. Click them to give them sweets.
- **Easter**, from two weeks before until Easter Monday: eggs and branches.

Presents go by the calendar, whatever season you choose. With **No seasons** there are none. When you switch Christmas off, nothing you've been given goes away, and presents still under the tree wait until it's back or the holidays are over.

## Outside

The grass and the trees grow in real time, even while Switchboard is closed. Firms come to mow the lawn and trim the trees, and at Christmas a plough clears the snow. That costs nothing either.

To turn off the life outside, go to **Studio** in the office. The work still gets done, but you don't see anybody.

Designing a desk costs a few thousand tokens of your plan. Turn that off under **Studio** in the office, and workers roll dice instead.
