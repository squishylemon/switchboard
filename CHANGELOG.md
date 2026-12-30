# Changelog

What changed in each version. Switchboard shows this after an update, and the notes on each release come from it.

## 0.5.1

### Usage limits and tokens

- An account whose weekly limit is used up no longer counts in the average of the 5-hour limits, because it can’t work until its week starts again. The sidebar and **Settings → Usage** say how many aren’t counted. If every account’s week is used up, they say so, and when the first one resets.
- **Settings → Usage** now shows for each account how many tokens it used in all, in this 5-hour window and this week, and an estimate of how many its limits allow, how much is left and how long that lasts. While there isn’t enough to go by yet, it says so. The estimate depends on the model and the kind of work, and use outside Switchboard can make it too low.
- The token counts now include everything agents write, work that was stopped, and agents that finish after Claude’s answer. Numbers from before this version stay as they were, a bit too low.

### The studio’s wages and a starting loan (not in Lite)

- The studio’s wages and rent now only run while somebody works, and for 10 minutes after that, or up to 30 while a command still runs in the background. While everybody waits for a usage limit or for your answer, or when Switchboard is just open, nothing is added. **The books** say whether pay runs and why. What the studio already owes stays and still gets paid.
- A new studio can take a starting loan for 1, 2 or 3 more people, so you don’t have to begin with one. Choose it when you open the studio, or under **Hire** in one that’s already open, if it’s still in the garage, owes the bank nothing and can’t pay for them itself. You pay back 10% more than you got, a little on each payday, and only from what’s left after wages and rent. The amount never grows, and you can pay it all back early in **the books**. Each studio gets one.

### The office from the start, and who changed a file (not in Lite)

- A project’s office is now open from the start: switch between the project’s page and its office at the top right, also before the first session. You can hire, shop and decorate there, and your first message from the office starts a session in that same studio. If the project has no folder yet, the office tells you and asks for one before the first message.
- **Files** in the studio now shows when a command changed a file, also when several agents work at once, a development server runs, the command commits what it changed, or the project is big. If it isn’t certain who changed it, it says **Claude’s team** with the possible names. If only something long or in the background ran, it says **While a command ran**, because that can also have been you. Uncertain changes don’t count as anybody’s work. For earlier sessions, files are marked afterwards if the conversation clearly shows that Claude or an agent wrote to them.

## 0.5.0 (29 December 2026)

The stable version before this one was 0.4.1. If you come from there, 0.4.2, 0.4.3 and 0.4.4 are new for you as well. They brought a list of background tasks, messages that wait for a usage limit, a spelling checker and **Bypass permissions**. The [full changelog](https://github.com/squishylemon/switchboard/blob/main/CHANGELOG.md) has all of it.

### Agents keep working through limits and restarts

- On Windows, when an account reaches its limit while agents or commands run in the background, Claude now changes accounts without a restart, and they work on. This only happens after the limit is really reached, and only between accounts you’ve added and turned on.
- If you’d rather have it as before, turn off **Keep agents working when that happens** in Settings. Switchboard also goes back to the old way by itself when the change doesn’t work, and on macOS and Linux it always does.
- If you close Switchboard or it updates while Claude or its agents are working, they go on after the next start, within a day. A command that was cut off isn’t just run again: Claude is told to check first what it did. You can switch this off with **Continue by itself after a limit** in Settings.

### You decide about programs a folder brings along

- Some folders have hooks, connectors or other programs in their Claude Code settings. Before your first message there, Switchboard now shows what would run, and you choose: **Trust this folder**, **Start without them** or **Cancel**.
- It asks once for each folder, and again if those programs change. Other folders ask nothing, and folders you already worked in with Switchboard stay as they are.
- Without them, Claude also doesn’t get the folder’s CLAUDE.md, skills and settings.
- In **Bypass permissions** nothing is asked. The session says what the folder brings, with a button to turn it off.
- Change your choice under **Settings → Plugins & connectors**. Until you decide, connectors from a folder are listed there as not started.

### Switchboard stays in the background

- After an update, Switchboard opens again without taking the focus from the program you’re in. The same goes when you do something else while it looks for an update, and when an agent starts it.
- A development server that an agent starts no longer opens its page in your browser, if it follows the usual `BROWSER` setting. Vite does, for example. A program that an agent opens on purpose can still come to the front.

### Units, time and money

- **Settings → General → Units, time and money** has one place for 12- or 24-hour times, the order of dates, and metric or imperial measures. Each starts out the way your computer does it, and a change shows at once.
- What tokens would cost on the API is always in US dollars and now says US$.

### Open source

- Switchboard is fully open source under the MIT license, and forks are welcome. The README and **Settings → General → About** now say so, and how to credit the original project.

### Small fixes

- When you use a free limit reset, a usage reading that arrives late no longer makes Switchboard say that a reset was used when it wasn’t, or the other way round.
- While the Claude Code window for a free limit reset is still open, you can’t start a second reset any more, not even after a restart of Switchboard. If you say the window is closed, Switchboard checks first and tells you what’s still running. If it can’t tell, it explains the risk before you unlock.
- A session that waits for a limit goes on as soon as a reading shows that the account is free again, even if only a little was given back.
- **Settings → General → Spelling** lists the words you added to the dictionary, and you can remove each one. A removed word counts as misspelled right away. In text you’ve already written, the line comes back once you change that text.
- After **Stop**, a background task says “Stopping…” until it has ended. If it can’t be stopped, you see why and can press **Stop** again.
- While a permission or a question waits for you, the command log says so. It used to say “Nothing running”.
- A permission card only says “Outside the session’s folder” when the file or folder really is outside.

### If your posts go out by themselves (not in Lite)

- Agree to automatic mode once more after the update, under **Marketing & support → Approval**. It now covers more: work that starts by itself, and a new last line under each post. Until then, drafts wait for you.

### X, LinkedIn, Instagram and more in Marketing & support (not in Lite)

- One key can now connect several platforms at once. **Buffer** and **Zernio** are services that post to them for you. Under **Marketing & support → Channels**, connect **Buffer** or **Zernio**, then choose which accounts the project uses. That covers X, LinkedIn, Facebook, Instagram, Threads, TikTok, Pinterest and Bluesky.
- X, Facebook, Instagram, Threads and Bluesky can be automatic that way. LinkedIn, TikTok and Pinterest want a person behind every post, so each one waits for your approval.
- Your posts, pictures and videos go through the service you choose. Approval, limits and **Stop everything** work as on any other channel.
- X is new in the list. Without a service, you post there by hand.
- Every channel says whether it’s free or only works with something paid, and what we found about the price. You can show only the free ones.
- What goes out by itself now ends with “Automated with Switchboard”. On Mastodon and DEV it also says that an AI wrote the text, because their rules ask for it. If a picture or video was made with AI, platforms with a label of their own still get it.
- This was only tried with stand-ins, not with real accounts at Buffer or Zernio. Start with a post you approve yourself.

### Setting up a platform, step by step (not in Lite)

- Every platform and service under **Marketing & support → Channels** now has instructions with pictures: which page to open, what to click there, and where to paste the result. Platforms you post to yourself have them too.
- The pictures are simplified drawings, with the place to click framed and numbered. They fit light and dark themes and narrow windows, and screen readers get them in words.
- At the end, it says how you know that it worked, and what helps with the most common problems.
- Where a platform’s help doesn’t give a name, the step says so.

### Devlogs about what’s coming (not in Lite)

- When the Marketer works by themselves, they now also write a series of devlogs about the next version. It comes from the part of your project’s changelog that isn’t released, a few things at a time, and nothing is told twice.
- Each post has to say that it isn’t out yet, and can’t name a date. Switchboard checks both before it saves the draft, and leaves out what sounds like security or has private paths or keys in it. It goes by words, so read a draft before you approve it.
- They count as devlogs, so there’s still at most one a day, and they wait for your approval or go out by themselves as you’ve set it.
- You can switch only these off under **Marketing & support → By themselves**. Without a changelog, or without a version tag or an “Unreleased” heading in it, there are none.

### Safer pictures, videos and long texts in posts (not in Lite)

- GIFs go out without comments and data that programs left in them. They play and loop as before.
- MP4 and MOV videos go out without GPS tracks and other hidden tracks, also on YouTube and Vimeo. Subtitles inside the video file go, too: add them as a file of their own. If something like that can’t be taken out, the video isn’t sent and you see why. Other kinds, such as WebM and AVI, aren’t checked.
- Switchboard no longer stops for seconds while it checks a long text.
- Bluesky works through Buffer or Zernio. The direct way stays off, because it was never tried with a real account, and Bluesky’s row under **Channels** says so.

### Small fixes in Marketing & support (not in Lite)

- The **Outbox** says why an approved draft waits: a break the platform asked for, the limit for automatic posts, or a platform that can’t be reached, and when it goes on.
- If connecting a channel fails or you cancel it, everything but the keys is still filled in, and the reason is next to the button.

### A board for each project, also on GitHub (not in Lite)

- A project’s page now has a **board** with milestones, their progress, and issues with the face and name of whoever works on them. It’s off until you click **Turn on…**.
- Claude keeps it: your testers file what they find, Claude gives each issue to somebody with the right skill, and closes it with a note once it’s fixed. The commit or pull request is linked if there is one.
- **Only here** keeps everything on this computer. **Also on GitHub** has Claude keep the same milestones, issues and labels in the project’s repository, without asking each time. In a public repository, everybody can read them; Switchboard says so before you agree.
- The access token needs **Issues: Read and write**. If a right is missing, the board says which one and how to add it.
- GitHub only assigns real accounts, so your employees are on an issue with a label and a line in the text. If you like, the repository’s owner is assigned as well.
- Security problems stay on this computer, and so do issues with paths, e-mail addresses, keys, or names of your accounts and conversations. That check can miss something.
- At most 10 new issues and 60 changes go out in an hour, and nothing is deleted. During a break, without internet, or with a missing right, everything waits and goes out later.
- Other people’s issues are left alone unless you or Claude pick one by its number. Claude doesn’t get to read what strangers wrote there.
- This was only tried with a stand-in, not on GitHub itself.

### How much the team may use, and ideas from designers (not in Lite)

- Under **Studio → Token use** you choose how much the team may use, in six levels from **Bare minimum** to **No limit**. A level sets how many people work at once, how much is tested, who checks it, and at the lowest two how much effort they put in. **Balanced** works as before and stays the default.
- **Automatic** goes by how much of your 5-hour and weekly limits is used and how much of their time is gone. The aim is an update of a project within one to two five-hour limits. It shows what it chose and why, and never goes above the level you allow.
- At every level, each job goes to the person skilled for it, and nothing you asked for is left out to save tokens.
- When a request leaves something open, one of your designers looks at it before the work starts, and suggests up to three changes with reasons. You tick what should go in, or choose **As I said it**. The work waits for your answer.
- Under **Studio → Ideas from designers**, you can also let recommended ideas go in without a question, or switch them off. You’re still asked about large changes, costs, accounts and anything beyond your request. The two lowest levels leave these ideas out.

### The network rack: who can come in, and where the team may go (not in Lite)

- The network rack in the office now has a firewall, a router and a UPS, whatever its size. Their lights show who can come in and where the team may go. Click one, or go to it with Tab.
- The UPS at the bottom, a battery for power cuts, is only there for the looks: it shows nothing about your computer’s power.
- The firewall shows which programs on this computer wait for connections, who can reach them, and what Claude started. Switchboard only looks: it never changes your computer’s firewall and never sends the list anywhere.
- Find a port by program or number, sort the list, or show only what others can reach. If Switchboard can’t tell whether others can reach one, it says so.
- **Stop** ends a server that Claude started, after asking you. Other programs can’t be stopped there.
- The router sets where the team may go on the internet. It has three positions for each studio: **Everything** (as before), **Only allowed sites** and **No internet**. You can set a stricter one for a single employee.
- The router keeps the list of allowed sites and shows what was refused, with **Allow** beside it. Printers, routers and other computers in your home network have a switch of their own, which is off under **Only allowed sites**.
- Switchboard refuses web tools, connectors and commands it recognises, and says what was refused. A command can still find a way around this. It’s a rule for Claude, not a lock.
- With **Bypass permissions**, nobody is asked: Claude gets a no with the reason, and goes on without it.
- If a session is running when you turn away from **Everything**, only part of the rule counts until your next message, and the router names these sessions. If a rule can’t be applied, Claude doesn’t start and Switchboard says why.

### Raises, hiring and letting go by themselves (not in Lite)

- **Studio → By itself** has three switches. In a studio you already have, all three are off until you choose. In a new one, fair raises are accepted by themselves, hiring is only suggested, and nobody is let go.
- Fixed rules decide, not Claude. Each decision is in the books with its reason. While hiring is on, Claude is told in one line how to say that a skill is missing.
- **Raises:** accepted up to 10% above what’s fair, once in 7 days, and only if the safe still covers 14 days of pay and rent. Anything higher comes to you. **Pay it, and always do this** on a request switches it on.
- **Hiring:** when a skill was missing for 3 jobs in 14 days, or everybody who has it is often busy. At most one person a day and two a week, up to a number you set. You can undo such a hire for 7 days and get back what it cost.
- **Letting go:** only after 20 working days without a job, or when the studio is deep in debt, and with notice of 24 opening hours. **Keep** or a new job ends the notice. The last one with a skill never goes by itself, nor does anybody you marked **Stays**.
- **Former colleagues:** whoever leaves can be asked back for 60 days, under Hire, with their record, friendships, desk design and car. That’s also true when you let them go yourself.

### The studio’s money and opening hours (not in Lite)

- You can choose a currency for the studio’s play money, under **Settings → General → Units, time and money**. It’s only a sign: the amounts stay the same.
- Opening hours can be typed in either way, such as 17:00 or 5 pm.

### The team in the office (not in Lite)

- The team on the left of the office now fits on the screen with up to 18 employees in most windows. From seven employees on, it’s in groups: who’s waiting for you, who’s working and on what, and who’s free.
- The arrow at the top of the list folds it down to the faces. In a small window you see the faces first, and the arrow opens the names and jobs.
- Nobody changes place while the mouse is over the list. In a team of up to six, everybody keeps their place.
- With the keyboard, Tab goes to the list, and the arrow keys go from one person to the next.

### Life in the office (not in Lite)

- Now and then somebody spills a drink, leaves a cup on a table or drops some crumbs. It stays there until somebody cleans it: tidy people do it at once, messy ones whistle and walk off, and after 20 minutes whoever is free takes care of it.
- You can hire a janitor for the studio, under **Hire**: they mop, wipe up spills, empty the bins and water the plants, by day with the team or in the evening. They cost $40k of play money a day, need no desk, never get a job and use no tokens. You can let them go and ask them back.
- People spend some of their breaks at a screen, on phones, computers and the TV: short videos on Blip, streams on Lantern, longer ones on Longplay, and a voice channel in Cabin where they talk to each other. All of them are made up.
- There are birthdays with a cake and paper hats, a high five after a big job, and a parcel by the door when something was bought.
- When it rains, you see umbrellas and wet footprints. Plants on desks grow with the weeks, and at night the lights go out where nobody is.
- Somebody tired now lies down on a daybed for a nap, under its blanket. You can too.
- A job always comes first: whoever gets one drops everything and goes to their desk.
- Choose how much of this you want under **Studio → Life in the office**: **Lively**, **Calm** (no spills, fewer screens) or **Off**.

### What’s on the monitors (not in Lite)

- Between two steps, and on a second monitor, you now see the program somebody makes things with. The 2D artist paints a picture layer by layer, and the 3D artist turns a block into a finished model.
- UI and game designers, sound designers, testers, security engineers and writers have programs of their own, too. If a 2D artist has just looked at a picture, it’s on the canvas.
- The Marketer also has the comments under a video open, and Support a chat with questions. As before, no real messages are shown there.

### Auto decorate makes rooms (not in Lite)

- **Auto decorate** now makes places out of your office: to read, eat, play, meet or sit by the fire, each with its own rug, light and plants. The biggest office looks furnished, too.
- You can choose the kind of room, such as a library, an arcade, a greenhouse or a diner.
- It can also do the **garden** and the **wallpaper and floor**. In the garden it only adds things.
- Tick “Leave everything I have where it is” to only add new things.
- The budget goes to many things that fit together instead of a few dear ones, and is never exceeded.
- Each layout gets a score for looks. If nothing better is found, it says so.
- The office no longer freezes while it looks for a layout, even with 200 things.

### Ten new cars and a bigger workshop (not in Lite)

- The car dealer has ten new cars, from the Crumb for 160k to a Lunar Buggy for 10M. The Sunday Roadster drives with an open top and closes it when it rains or snows. New employees can wish for them, too.
- The workshop has 27 new extras: matt, metallic, two-tone and chameleon paint, wood panels, your studio’s name on the doors, wheels with rings of light, a surfboard on the roof, eyelashes and more. You only see what fits your car.
- Write your own number plate, with up to 7 letters and digits. After the first one, changing it is free.
- Your team buys some of the new extras as well. Everybody’s car stays as it was, and people you hired before still dream of the same one.

### Seasons and mugs in the office (not in Lite)

- Choose the season in the office, under **Studio**: by the calendar, always Christmas, Halloween or Easter, or none. You can also switch off the snow. It goes for all studios on this computer.
- Presents go by the calendar, whatever season you choose: they’re for sale from 1 December to 6 January, and your team gives you theirs then. Without a tree, you find them under **Studio → Presents**. With **No seasons** there are none.
- Nothing you’ve been given goes away when you change the season. If you switch Christmas off during the holidays, presents under the tree wait until you switch it on again or the holidays are over.
- If you had switched the decorations off, there are no seasons, as before. Your team doesn’t give you presents then, either.
- When people drink at their desk, the mug now leaves the desk, is in their hand and goes back, also in the normal view of the office.

### The room is gone (not in Lite)

- The pixel-art room behind the gamepad button isn’t there any more. The office shows the same work, with more people. Your sessions and settings stay as they are.

### Small fixes in the office (not in Lite)

- Whoever sits on a sofa, armchair, bench or rocking chair that’s turned away no longer disappears behind it: their head shows above the back.
- **Show the whole office** no longer cuts off the last parked car while the team’s list is open. In very small windows, the largest office still doesn’t fit.
- The office opens with the whole building in view. In some window sizes it opened one zoom step too close.
- **Auto decorate** keeps desks away from the front door when there’s room, so its frame no longer covers a name plate. Wide things beside a side wall, such as a teddy bear or an armchair, no longer stick out over it, also where you put them yourself.
- The studio can have pets since 0.4.4. When the weather is nice, cats and dogs now rest in the garden’s pet house now and then.
- An office dog greets somebody every morning when the team comes in, and runs after whoever was quicker.
- The bank now lends a studio at most 8 days of pay and rent. A debt you already have stays as it is, and doesn’t grow while it’s above that.
- A studio in debt pays that back before it buys anything new. If something costs too much, its button is off, and next to it is how much is owed and how much is free to spend. Pay, rent, undoing and letting go always work.
- Claude buys things for the desk sooner, also when Switchboard only runs a few hours a day.

## 0.4.4

### 1,842 new things for the office (not in Lite)

- There are 1,842 new things to buy, in 25 styles from pallet wood to royal. Not everything comes in every style.
- The shop under **Build** is new. Search it for something like “gothic chair”, or choose one style for everything. You can also show only what you can afford, what fits, what you own or your favourites.
- New furniture can be changed to another style where it stands. A dearer style costs the difference. For a cheaper one, you get 70% of the difference back.
- Put eight different things in one style in your studio, and you can hang up that style’s plaque. It’s only for show.
- **Auto decorate** can buy its new décor in a style you choose.
- **Build → Building → Photo** takes a picture of the whole place or of what you see right now. What people say and work on isn’t in it.
- A studio you already have looks as before until you change something.

### The house, the garden and the car park (not in Lite)

- Design the studio’s sign under **Build → Building**. It comes in eight shapes and all 25 styles, for the path, the roof or the road. Choose the lettering, the light and a text of up to 24 characters.
- The house has eight fronts, from brick to gold. One you’ve paid for stays yours, so you can switch back for free.
- Furnish the garden with benches, swings, hot tubs, gazebos, fire pits, fences and more. When it’s light and dry, people take some of their breaks there.
- A tree makes room for what you put in its place, and is back when that goes.
- The car park has room for carports, charging points, bollards and painted spaces. A bay sign keeps a space for somebody.
- Choose the car park’s surface, markings and paint, and upgrade it up to three times. The last upgrade has a turntable that shows a car of your choice.
- You can make your car electric. It then plugs in at a charging point.

### Pets (not in Lite)

- The studio’s cat can have company: rabbits, tortoises, dogs, ducks, robot pups and more cats. Adopt them under **Build → Pets**. How many can live there depends on your building.
- The cat you have stays. You can now give it a name and another coat.
- Each kind has its own habits. Cats sleep on warm racks and keyboards, dogs meet people at the door, and robot pups charge at a socket. When the tortoise crosses the car park, cars wait.
- Click a pet to pat it and see what it’s up to. One pat an hour counts, and ten make a heart. From one heart, it follows you for a while after a pat. From three, it sometimes naps at your desk. At five, there’s a photo of the two of you on the desk.
- They need nothing, and people walk right through them.

### Marketing and support by themselves (not in Lite)

- The Marketer and the Support specialist now start by themselves while Switchboard is running. **This is on by default** in every project where you’ve hired them and connected a channel, and their work uses tokens of your plan.
- To turn it off, open **Marketing & support** on the project’s page, then **By themselves**. There’s a switch for each of the two. You also see what ran last and what’s next.
- What goes out still follows your choice under **Approval**. Drafts wait for you in the **Outbox**, unless you agreed to automatic mode.
- If you use automatic mode already, agree to it once more after the update, under **Approval**. It now also covers work that starts by itself. Until then, drafts wait for you.
- Support starts when somebody writes something new, at most every 15 minutes, and answers several messages in one go.
- The Marketer writes a devlog when there was work on the project: at most one a day, or every two, three or seven days if you prefer. A new version gets its post right away, also when its tag is only on GitHub or another remote, but no more than three posts in 24 hours.
- Switchboard looks for new messages and changes without Claude, so without a reason to start, no tokens are used. If all your accounts have used 80% or more of a limit, the two wait until there’s room again.
- This was only tried with stand-ins, not with real accounts on the platforms. Stay with **Hand picked** at first, and read what they write.

### Pictures and videos in posts (not in Lite)

- You now choose who can see automatic videos on YouTube and Mastodon, under **Approval**. Until you’ve chosen, they wait in the **Outbox**, also if you agreed to automatic videos before.
- Posts on Discord can have up to ten pictures, or nine and a video of up to 20 MB.
- The Marketer can take pictures of your project’s own pages. On Windows, you can also choose a program under **By themselves**, and they can take pictures of its window. A post with a picture of that window, or of a page from a server on your computer (localhost), always waits for you.

### Pay by time (not in Lite)

- A salary is now for 24 hours, and each payday pays for the time since the last one. With a payday every 5 minutes, that’s 5 minutes’ worth.
- Everybody earns the same day and night, with work or without. There’s no overtime any more, and working hours only decide when people come in and go home.
- Pay and rent only run while Switchboard is running, but then in all your studios, also when it’s minimized or in the background. While it’s closed or the computer sleeps, nothing is added.
- You see what a salary comes to on each payday when you hire somebody, when they ask for a raise and under **Pay**.
- What you owed before the update stays owed.

### Spelling

- Misspelled words are underlined where you write text, such as in the message box. Right-click one, or press the menu key, for up to five suggestions.
- If a word is right, choose **Add to dictionary**. On Windows and Linux, Switchboard already knows the names of your projects.
- Checking happens on your computer, and no text is sent anywhere for it. If Windows or Linux has no dictionary for your language, Switchboard downloads that one file from Google.
- Turn it off under **Settings → General → Spelling**. On Windows and Linux, you can also choose another language there.

### Small things and fixes

- A right-click in a text field now opens a menu with Cut, Copy, Paste and Select all.
- This version was only tested on Windows. It hasn’t been tried on macOS and Linux yet.

### Small things in the office (not in Lite)

- When Switchboard brings back a studio from a file that was put aside, things this version doesn’t know no longer stop it.
- Once you’ve put something new in a studio, stay on 0.4.4. Older versions don’t know the new things, so the studio may not work there.

## 0.4.3

### Background tasks

- A new panel lists the commands and agents that run in the background, in all sessions. Once there is something in it, a button in the top bar opens it.
- Look at the output of each one, or stop it.
- You can also edit a command and run it again, or run commands of your own. Switchboard runs those, not Claude.

### Messages at a usage limit

- When an account is at its limit, Switchboard checks its usage again before it holds a message back. If you’ve used a reset somewhere else, the message goes out right away, or after about a minute if the usage was only just checked.
- Otherwise your messages wait above the message box and go out in order once the limit has reset. You can edit, move or remove them until then, or click **Try now**.
- Each one goes out when Claude and its agents are through with the one before. **Stop** pauses them until you click **Resume**.
- They’re still there after a restart. If Claude was working when Switchboard closed, they wait until you click **Resume**.
- When Anthropic’s servers are busy, the messages wait too. Switchboard tries again by itself, less and less often, for up to 12 hours.
- This needs **Continue by itself after a limit**, which is on by default.
- New next to it: **Keep this computer awake while messages wait**. It’s off by default.

### Free limit resets

- Pressing Enter too early can no longer use up a reset when your account already trusts a folder above the one Switchboard opens. Switchboard doesn’t open Claude Code then, and sends you to claude.ai for the reset.

### Your computer in the office (not in Lite)

- You now have a computer of your own in the office, with **Files**, **Chat**, **Requests**, **Studio** and **Jobs**.
- When Claude or somebody in the team needs your okay, you answer under **Requests**.
- Drag the left edge of a panel to make it wider.
- In the chat, the mouse wheel now scrolls through the row of people.

### The studio (not in Lite)

- Notes from finished jobs go into a notes drawer with room for 300. **Tidy the drawer** moves them to **Older**, and nothing is thrown away.
- The movers keep working while **Build** is open.
- Files changed by a command now count for whoever ran it, but only when it’s certain who that was.
- Claude looks for a small job for everybody whose skill fits your request. Whoever has no fitting job stays free.

### Marketing and support (not in Lite)

- With **Bypass permissions**, what strangers wrote to the Support specialist stays closed to Claude. Claude is told so, and you aren’t asked. Work on a stranger’s report still asks about everything.
- In automatic mode, a text with invisible characters now waits for you. Before, only the captions of videos were checked for them.
- A post about a new version now goes to all your connected platforms at once, and a devlog to all of them that suit devlogs. You see it on one card and send it with one button.
  - Every platform gets the same text, or a shorter version where the limit is short. You can leave a platform out, or change the text for only one.
  - If it fails on one platform, it still goes out on the others.
  - Where you post yourself, the text is ready to copy once you approve it.
  - GitHub gets a new version as a release. It needs the version’s tag, which has to be on GitHub already.
  - In automatic mode, the whole post waits for you if one of its platforms needs your approval. The daily limits still apply, so it may go out later on some platforms.
  - This hasn’t been tried with real platforms yet, so check your first posts there.

### Fixes

- On Windows, Claude Code and the commands it started could keep running after you closed Switchboard. Now they’re ended, and Claude can finish writing its transcript first. Closing can take 3 to 4 seconds while Claude is working. A program that a PowerShell command starts separately can still stay open.
- **Bypass permissions** could still ask in some sessions. Now it never asks for permission:
  - Commands on Claude’s memory or Switchboard’s own folder go ahead.
  - A session keeps its permission mode when you restart Switchboard, and waiting messages follow when you turn bypass on or off.
  - If Claude Code’s settings forbid bypass, the session says so and nothing is allowed before that’s known.
  - The command log now says why you were asked.

## 0.4.2

### Bypass permissions

- With **Bypass permissions**, Claude no longer asks before commands, file changes, plans and connector tools.
- Turning it on shows a warning first. After that it counts at once, also for requests that are already waiting.
- Claude’s own questions still come to you, and so do forms and sign-ins from connectors. What you set to **Always deny** stays denied.

### Easier to read

- Faint text is easier to read in the Dark, Light, Paper and Slate themes, and so is muted text in Dark, Paper and Slate. The orange in Dark and Light is a little darker, so white text stands out better on it.
- Your own themes keep the colours they set. Colours they leave out come from the built-in theme, so those can change.

### The studio (not in Lite)

- The studio is set up to use fewer tokens. Claude gives work to as few people as it needs, with short briefs, and has it checked once.
- For a job that has nothing to do with somebody’s last one, they start fresh. That way they don’t read all of the old one again.
- Claude gets the full team list once, and after that only what changed.
- Somebody with a long job is now asked after 45 minutes whether a colleague could take over a part, not after 20.
- **Bypass permissions** counts for everybody in the studio too. Work on a problem report still asks about everything, and commands that touch Switchboard’s own data can still ask once the Support specialist has worked in that conversation.

## 0.4.1 (26 December 2026)

### Marketing and support (not in Lite)

- A project can now have accounts on other platforms, where the Marketer publishes and the Support specialist answers. Open **Marketing & support** on the project’s page.
- Every draft waits for you, and only goes out as you approved it. Or choose automatic for the Marketer or the Support specialist, only on the channels you agree to.
- You can connect Discord, GitHub, YouTube, Mastodon, WordPress, Ghost and Telegram, and choose automatic there. You can also connect DeviantArt, Lemmy and DEV, where you approve everything that goes out.
- The Support specialist reads the comments on them and drafts answers. That doesn’t work on Discord and Ghost, and on DEV and Hashnode you answer yourself.
- The connections to the platforms were only tested against local test servers, not with real accounts. Start with **Hand picked**, and look at your first posts on the platform.
- Files can have hidden data in them, such as the place a phone wrote into a photo. Switchboard takes that out of pictures, and out of videos for Mastodon and Telegram, but a route recorded by an action camera can stay in. GIFs, and videos for YouTube and Vimeo, go out exactly as they are.
- Bluesky is in the list of channels too, but Switchboard can’t connect it yet.
- You can also connect Vimeo, for videos and answers. You approve each one. With a free account, you have to ask Vimeo for upload access first. If a video looks real but was altered or made with AI, it can only go up for **Only you** first. Set Vimeo’s label for that on Vimeo itself, then open the video to others.
- You can also connect a blog on Hashnode, if it has the paid Pro plan. You approve every post, and answer comments there yourself. Hashnode counts posts that are mainly there to promote something as spam.
- Some have conditions. WordPress.com needs a paid plan with hosting features. Ghost’s smallest hosted plan can’t be connected. Telegram needs a bot for each project, and a discussion group for comments.
- Lemmy needs a server with version 0.19 and the real password of your account. Switchboard doesn’t keep the password, but a separate account is safer. Some servers limit promotion or want accounts like this marked as a bot, so read their rules first.
- Articles on DEV carry DEV’s own AI label. **Fully Autonomous** is already selected for what the Marketer writes, and only you can change it. DEV doesn’t allow articles an AI helped with to promote a business, a program or a course, not even your own.
- For Reddit, LinkedIn, Steam, Threads, Pinterest, Facebook, Instagram and others, the text is ready to copy and you post it yourself. Most have a checklist. Threads only lets apps sign in that have a server of their own, and Switchboard has none.
- Start both with a click: **Write a devlog about the latest work**, **Make a devlog video** or **Write about the latest release** in the **Outbox**, and **Draft replies to new comments** in the **Inbox**. If nobody has that skill yet, there’s a button to hire somebody.
- Drafts show their pictures and videos, just as they go out. If a file has changed since, the draft can’t go out.
- The Support specialist can also write posts for your Discord server, with a webhook of their own.
- **Stop everything** holds back all posts and answers, in every project, until you allow sending again. It also interrupts the work on reports.
- Switchboard encrypts the keys it keeps on this computer, and doesn’t give them to anybody in the studio.
- In automatic mode, a text waits for you first when it has something unusual in it. That’s a link or an address that leads outside the project’s own pages, a mention of somebody other than the person it answers, an e-mail address, a phone number that starts with +, a Bitcoin or Ethereum address, HTML, or a pointer to another project. It also waits when it says nearly the same as a recent one. Titles, and the texts and captions of a video, are checked too.
- Links to files, commits and raw files in your own repository wait too, because strangers can put things there.
- You can add up to 20 pages of your own that automatic mode may link to, like your site or your game’s page on itch.io.
- In automatic mode, Switchboard itself adds the notice that an AI wrote a text. You can turn that off for each channel that can be automatic. On Mastodon and DEV it’s always there, also when you approve each text.
- What couldn’t go out automatically within 24 hours waits for you.

### Devlog videos (not in Lite)

- The Marketer can now make devlog videos: up to 3 minutes long, or a Short of up to 1 minute. They choose pictures from your project and plan the scenes. The video has text on the screen and music, but no voice.
- Choose one of 5 styles: clean, adventure, pixel, paper or loud.
- Make a video from scratch under **Videos**, or change one the Marketer made: its scenes, texts, pictures, style, music and thumbnail. A preview shows at once how each scene looks.
- If you change a video that’s in a draft, make it again. The draft gets the new one and needs a new approval.
- Or have the Marketer start on one with **Make a devlog video**.
- Your own computer makes the video. How long that takes depends on how fast it is.
- The video goes into a draft, with its thumbnail, captions, title and description. Nothing is uploaded until you approve it, or automatic mode allows it.
- On YouTube, the captions are uploaded with the video. Choose their language in the draft.
- The Marketer makes at most 10 videos a day for each project.
- Videos that no draft or post uses are deleted after 30 days, or earlier if a project has more than 3 GB of them.

### Problem reports (not in Lite)

- Let a report from the Support specialist through, and Claude works on it in a conversation of its own. It works in a separate copy of your project, so your files stay as they are.
- Claude asks you there before every command, change, connector and look at the web, whatever your settings say. These requests are marked **From a stranger’s report**.
- Look at the changes file by file. Files with a warning are listed first. Copy them and put them in yourself with `git apply`, or drop them. Git keeps dropped changes for 30 days.
- Or click **Merge the changes**. That puts them into your current branch as one commit, and nothing is pushed. It was only tested on Windows with git 2.55.
- At most 3 reports start in 24 hours for each project, one at a time. The others wait for their turn, and you can pause them.
- If the Support specialist is automatic, reports start by themselves, but only if you agreed to that.
- You need git 2.41 or newer, and your project has to be a git repository. The copy only has what’s committed, without installed packages or files such as `.env`, so some projects may not build there.

### Free limit resets

- On Windows, you can now use a free limit reset from Switchboard. Choose **Use reset…** under **Settings → Usage** or **Settings → Accounts**.
- If Switchboard doesn’t know of a reset, choose **Check for a free reset…** under **Settings → Usage**. Claude Code then looks for one, and you decide whether to use it.
- A window opens for that account and waits until you press C. Then Claude Code starts in it and asks whether to trust an empty folder: choose **Yes**. After that, it asks once more before it uses the reset. A used reset can’t be undone.
- If you’ve lost that window, choose **I can’t find that window…**. Make sure it’s really closed first, or you could use a second reset by mistake.
- A reset only counts for the Claude account it belongs to.
- Afterwards Switchboard checks whether the reset was used. That usually takes about a minute. Until it knows, you can’t start another one for that Claude account, not even after a restart or if the same account is in your list twice.
- If Switchboard can’t tell, it stays locked. Look at your resets on claude.ai, then click **Unlock…** under **Settings → Usage**.
- A session that waits for that account goes on by itself once its limit is free.
- On macOS and Linux, there’s a link to claude.ai, where you can use the reset.
- Anthropic decides which accounts can do this. If Claude Code doesn’t know the command yet, use the reset on claude.ai.
- Some resets can be used at any time, also before you reach a limit. Claude Code turns those down once a limit is at 100%. They aren’t used up then: use them on claude.ai.
- Using a reset from Switchboard hasn’t been tried with a real one yet. If it doesn’t work, use it on claude.ai.

### Links

- A link in the chat or in the release notes now shows its full address and asks before it opens. If its text already is the address, it opens right away.

### Fixes

- Typing `/` in the message box and pressing an arrow key twice no longer takes down the whole window. This happened in 0.4.0.

### Cars and the car park (not in Lite)

- Your car and Claude’s now stand in the car park, in the two spaces closest to the door. Nobody else parks there any more.
- Everybody keeps a space of their own. There are two more than before, so there’s room for the largest team.
- Click your car to open your own panel.

### The job board (not in Lite)

- The board now shows only the jobs that are going on, with a card for each, up to 15.
- When a job is finished, somebody takes its card down and puts it in the drawer under the board.
- Click the drawer for the older jobs, sorted by day. With more than eight, you can search them by job or person.
- A link in a job’s report also shows its full address and asks before it opens.
- The awards are on the back of the board, and somebody turns it over by hand to see them. A new employee of the hour gets their picture put up there.

### The network rack (not in Lite)

- The rack grows with your team: from a router and a small switch to a rack of its own with 4 people connected, a full one with 9 and a large one with 15. You and Claude count too.
- Click it to see it up close. Every cable has its own port, with a light that shows whether its owner uses the network, uses only the computer, is at work or isn’t there.
- Pick a port to see whose it is, what they’re doing and their last three connections. The arrow keys go from port to port.
- The lights follow the tools and commands the agents use. They aren’t a recording of all your network traffic.

### More to customize (not in Lite)

- There are 25 new things in the shop, from a gumball machine and a pizza oven to a nap pod, a model railway and a dinosaur skeleton. Your team uses them, admires them and talks about them.
- There are 6 new wallpapers and 6 new floors, such as a mountain view, a lawn and the deck of a spaceship.
- Sofas, armchairs, beanbags, floor lamps and many rugs come in more colours.

### Auto decorate (not in Lite)

- Not sure where to put things? Under **Build**, **Auto decorate…** finds a new layout for everything in the office. Choose how much new décor may cost: from nothing to 10M tokens, but never more than what’s in the safe.
- You see it in the office first: the old places, what moves and what’s new. **Another one** looks for a different layout. Nothing moves until you agree.
- Then Heave & Niece come with their van and carry it out. That takes two minutes at most, or no time at all with **Finish now**.
- Don’t like it? **Undo auto decorate…** brings back the old layout, and you get the full price of the new décor back. That works until you auto decorate again or move to a bigger building.

### Claude’s own things (not in Lite)

- Claude now saves for things in Claude’s own taste, and buys them alone: small things for the desk and, once in a while, a car. The news says what it was.
- The shop where you bought things for Claude is gone. Everything you’ve already bought there stays Claude’s.
- You can set Claude’s day rate. Click Claude, then **Pay**. There you also see what Claude is saving for. **Things** shows what Claude has.

### Lock screens (not in Lite)

- Monitors lock when nobody is using them. There are more than 20 lock screens, and everybody has the ones that suit them.
- They change every one to two weeks. Legends also have one of their own.

### Life outside (not in Lite)

- There’s more going on outside. People walk by, some with a dog or a pram, and now and then it rains.
- The grass and the trees grow in real time, even while Switchboard is closed. When it’s time, a firm comes to mow the lawn or trim the trees. Grass grows fastest in early summer and hardly at all in winter.
- At Christmas, with the decorations on, it snows. A plough then clears the road and the car park, and two people clear the way to the door.
- It all costs nothing. To have it quieter, turn off **Life outside** under **Your studio → Studio**. The work still gets done, but you don’t see anybody. The weather stays. That counts for all studios on this computer.

### Christmas, Halloween and Easter (not in Lite)

- The office dresses up for the season, by your computer’s date: at Christmas from 1 December to 6 January, at Halloween from 15 October to 1 November, and at Easter from two weeks before until Easter Monday.
- People wear hats, admire the decorations and talk about them. It all costs nothing, and makes way for your furniture.
- At Halloween, children come to the door for sweets, most of them between 17:00 and 21:00. Click them to give them some. If you take too long, a colleague does it.
- Would you rather not? Under **Your studio → Studio**, turn off **Decorate for Christmas, Halloween and Easter**. That counts for all studios on this computer.

### Christmas presents (not in Lite)

- From 1 December to 6 January, you can buy presents for your team and for Claude. There are 12 to choose from, and one person can get up to 3 each Christmas.
- They wait under the Christmas tree. Click one to take it to whoever it’s for. A present makes them happier, most of all one that suits them.
- Your team has 3 presents for you too. Click one to open it.
- What’s left after Christmas is handed out. Everybody’s presents from earlier years are kept, so you can look at them again.

### Going back to 0.4.0 (not in Lite)

- Once you’ve hired a Marketer or a Support specialist, stay on 0.4.1. In 0.4.0, you’d see an empty studio. Nothing is lost: 0.4.0 only renames the studio’s file and leaves it in the same folder.
- 0.4.1 brings that studio back by itself. If you’ve founded a new one in its place, Switchboard asks when it starts which of the two you want. The other one is kept as a file. If another program is using the file, Switchboard tries again at the next start.
- Stay on 0.4.1 with new furniture, too. 0.4.0 doesn’t show the new things, and you can’t buy, move or hire there. Everything is there again in 0.4.1.

## 0.4.0 (25 December 2026)

### After a usage limit

- Claude now continues by itself when your 5-hour or weekly limit has reset. Switchboard sends a message for you, marked as automatic, also when only agents were cut off.
- If another account can take over, that still comes first. Otherwise a countdown above the message box shows when Claude continues, with **Continue now** and **Don’t continue**.
- Your computer has to be awake and Switchboard open. If not, Claude continues once they are again, unless the limit reset more than a day ago.
- It’s on by default and uses your plan. After three tries in a row that get nowhere, it stops. To turn it off, go to **Settings → General → Balancing**.

### Code in the chat

- Code now has the colours of VS Code, in many languages, with a header, line numbers and a **Copy** button.
- An edit marks only the lines that really changed, in red and green, with the code in colour. You see the same when Claude asks to make one.
- Files that Claude reads, commands and git patches are in colour too. Light and dark themes each get colours that suit them.

### Working with the team (not in Lite)

- Somebody you hire can start while Claude is working. Up to four new people can join that way, and others start with your next message.
- Claude splits big requests into jobs of about 20 minutes and shares them between everybody who is free and has a fitting skill.
- Ask Claude to split work that’s already running, and part of it goes to others. After 20 minutes on one job, a worker is asked to hand some over if somebody suitable is free.
- Monitors no longer stay on something old. While a command runs, you see that it’s running and for how long.
- When you move a chair, sofa or desk, whoever sits there moves with it.

### If you already have a studio (not in Lite)

- Your team, furniture and the money in the safe stay. Wages owed, rent and bank loans are cleared.
- Prices are much lower than before, so your workers’ savings are divided by 50 to match.
- Switchboard keeps a copy of the old studio in its data folder, as `office-before-0.4.json`.
- Don’t go back to 0.3.0 after this update. It would add money to your studio at the old, much higher scale.
- Each project now gets its own studio, and so does each session without a project. Sessions your team has already worked in stay with the old one.
- Would you rather have one studio for everything, as before? Choose **One for everything** under **Settings → General → Offices**. Switching keeps every studio.

### Money and working hours (not in Lite)

- The studio now earns the tokens its sessions use. A van brings them on payday, which is every 5 minutes unless you choose another time.
- Everybody has a day rate. You agree on it when you hire them, and the first hire in each studio is free.
- People who earn too little for their work ask for a raise. Accept, make an offer or say no.
- Set the working days and hours. Work outside them is never held up, but it’s paid as overtime, at one and a half times the rate.
- After every working hour, whoever got the most done for their tokens is employee of the hour.
- When the safe is full of cash, press it into silver, then gold, then diamonds, to make room for more.

### Desks, cars and people (not in Lite)

- Get a desk and a car of your own, and choose Claude’s too. You see each one before you buy it.
- Workers save for their desk piece by piece, then for better cars. There are 16 to drive, from the Pebble to the Boogatti Chirp, with paintwork, spoilers and neon.
- Look at a desk up close to see how they work: they type, switch windows, take screenshots and drink from their mug.
- Now and then a legend applies, such as a pioneer of computing, with a story of their own.
- The shop has more furniture, wallpapers and floors. You can turn more of it, and try walls and floors before you buy.

### What’s going on in the office (not in Lite)

- Agents pass each other notes about the work. In the office, somebody takes the note to their colleague’s desk.
- When somebody works with a console, an emulator or a small computer board, it stands at their desk.
- With a 3D printer in the office, models that workers make are printed and end up on their desk.
- Desks are connected with network cables. Click a cable to see what its owner uses the network for, going by their tools and commands.
- **Chat** opens Hallway, the team’s chat, on your own monitor. Read what your team tells Claude, write to Claude and answer its questions.
- **Files** shows what your team changed, and who did it. Files that only you or a command changed have no author, and files that usually hold passwords or keys aren’t shown.
- Everybody has a portfolio with their best jobs, files, pictures, models and awards.
- **Books** now has a payroll, with everybody’s day rate and what they’re owed. Claude has the same numbers on the monitor, in Paybook.

### Permission requests

- You now see everything before you approve. A popup from another session offers **Allow once** only for a short command that it shows in full. For anything else, such as file edits and connector tools, open the session first.
- The request in the session lists details it used to leave out, such as “Runs outside the sandbox”. Characters you normally can’t see show as codes.
- A double click no longer approves the next request as well.
- If you chose **Allow all edits this session** and then switch back to **Ask before acting**, that now counts from your next message, even when the session is already running.

### Fixes

- If the settings file gets damaged, Switchboard uses its last good copy, so your accounts and settings aren’t lost.
- Switchboard no longer freezes for seconds when a command prints one very long line. A message it can’t show no longer blanks the whole window, and you can read it as plain text. The same goes for extremely nested lists, which used to freeze the window.
- If a bug does take down the whole window, you get a page with a **Reload** button instead of a blank window.
- When Anthropic’s servers are busy, Switchboard no longer takes that for your usage limit.
- Removing an account no longer fails when another program is using its folder.
- A session no longer stays on “Working” after an agent in the background asked for permission. When you reopen a session, Claude Code’s internal notes no longer look like messages from you.
- A bit safer on Windows: with older npm installs of Claude Code, a program that lies in a project folder is no longer started by accident instead of Node.js. A few older ways of installing aren’t covered yet.
- The summary of a finished turn counts only the lines that really changed.
- On Windows, the text in the window you see during an update no longer covers the logo. Switchboard Lite has its own window.

## 0.3.0 (24 December 2026)

### Two editions

- **Switchboard** has everything. **Switchboard Lite** is the same app without the games: no room and no office.
- Both use the same accounts, sessions and settings, so you can switch at any time. Only one of them can be open.

### Updates without an installer

- **Restart and update** installs the new version in the background and opens Switchboard again. No setup windows.
- When you open Switchboard and there’s a newer version, it installs that first. You can skip it and open right away.
- After an update, a window lists what’s new. You can open it again under **Settings → General → Updates**.

### Projects

- Keep sessions that belong together in one project, with instructions that every new session in it starts with.
- A project’s page shows which sessions are waiting for you, working or done, and can link to your project on claude.ai.

### Plugins and connectors

- See which connectors (MCP servers) work, sign in to them, add your own, and switch them on or off for a folder.
- Find, install and update plugins. What you add works on every account.
- Type `/` in the message box to find commands and skills.

### The office (not in Lite)

- Run your own pixel-art studio. Hire people who are each good at one thing, and Claude splits what you ask between them.
- Everybody designs their own desk. Their monitors show what they’re working on, and their thoughts pile up as paper on the desk.
- Click somebody to see how they’re doing. Applaud and they carry on that way, or criticise and tell them what to change.
- Workers earn the tokens they use. What your plan allows is the studio’s income, and you can spend it on furniture and bigger buildings.
- Walk around yourself, or let your character run the place.

### The room (not in Lite)

- A safe replaces the fireplace. Tokens go into it, and at 600 million it’s full and the rest piles up on the floor.

### Fixes

- The taskbar and notifications show Switchboard’s own icon and name on Windows.
- Opening Switchboard twice brings up the window you already have, instead of a second one that could overwrite its data.
- Claude Code installed with npm now starts when the path to it has a space.

## 0.2.1 (23 December 2026)

- Switchboard keeps Claude Code up to date, so new models such as Opus 5.6 show up by themselves.

## 0.2.0 (23 December 2026)

- Finished turns fold down to a summary. The arrow shows every step.
- Very long conversations stay quick to open, scroll and type in.
- Agents get their own cards, with what they’re doing, their tokens and a Stop button.
- Screenshots and recordings Claude makes show up in the conversation.
- Token counts tick up smoothly.
- Free limit resets and special usage events, such as double limits, show while they’re available.

### The room (not in Lite)

- Watch Claude’s work acted out in a pixel-art room, with a helper for every agent.

## 0.1.1 (19 December 2026)

- Switchboard updates itself, on a stable or a nightly channel.
- Messages you write while Claude is working wait in a queue.
- Token counts for messages and sessions. The command log stays where you put it, and long jobs aren’t stopped any more.

## 0.1.0 (17 December 2026)

- The first release: several Claude accounts in one app, with shared sessions, permission popups, usage meters and themes.
