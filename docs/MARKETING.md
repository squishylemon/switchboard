# Marketing and support

Two people in the studio look after the world outside your project. You connect the accounts, and you decide what goes out. The [README](../README.md#marketing-and-support) has the short version. Switchboard Lite doesn’t have this.

**What was tested:** the connections to the platforms, and to Buffer and Zernio, were only tried against stand-ins on our own computer, not with real accounts. So start with **Hand picked**, and look at your first posts on the platform.

- **The Marketer** publishes posts, releases and videos, with a title and a text for each. A draft shows its pictures and videos just as they go out.
- **The Support specialist** reads what people write under them, and issues on GitHub, and drafts the answers. When somebody reports a bug, asks something or has an idea, the Support specialist writes a [report](#when-somebody-reports-a-problem). On Discord, the Support specialist can also write posts for your server.

Each project has its own accounts. Click **Marketing & support** on the project's page, then **Channels**, to connect one. Every channel says what it needs and where to get it. Connecting one doesn't publish anything.

Both start by themselves while Switchboard is running. That's on by default once you've hired them and connected a channel, and their work uses tokens of your plan.

Support starts when somebody writes something new, and the Marketer when there was work on the project or a new version. A new version is a version tag in the project or at its remote, such as GitHub, where Switchboard looks once an hour. Without either, nothing starts and no tokens are used. On the page **By themselves** you see what ran last and what's next, turn each of them off, and choose how often there's a devlog.

The Marketer also writes devlogs about the next version. They come from the part of your project's changelog that isn't released, a few things at a time, and nothing is told twice.

- Without a changelog there are none. It also needs an "Unreleased" heading, or a version tag, so that Switchboard can tell what isn't out yet.
- Each post has to say that it isn't out yet, and can't name a date. Switchboard checks both before it saves the draft.
- Switchboard leaves out what sounds like security, and what has private paths or keys in it. It goes by words, so read a draft before you approve it.
- They count as devlogs, so there aren't more of them. To switch only these off, untick **Also about what's coming in the next version** on the page **By themselves**.

To start one yourself, choose **Write a devlog about the latest work**, **Make a devlog video** or **Write about the latest release** in the **Outbox**, or **Draft replies to new comments** in the **Inbox**. That opens a new conversation in the project. If nobody has the skill yet, there's a button to hire somebody.

A post about a new version goes to all your connected platforms at once, and a devlog to all that suit devlogs. It’s one card in the **Outbox** with one button. Every platform gets the same text, or a shorter version where the limit is short. You can leave a platform out or change the text for only one, and if one fails, the others still go out. Where you post yourself, the text is ready to copy once you approve it. GitHub gets a new version as a release, which needs its tag. To write one yourself, click **Post to all platforms**.

In automatic mode, the whole post waits for you if one of its platforms needs your approval. The limits still apply, so a platform may follow later.

## You choose what needs your approval

You choose for the Marketer and for the Support specialist separately, on the page **Approval**.

- **Hand picked** is how it starts. Every draft waits in the **Outbox**. Change it, reject it or approve it. What goes out is exactly what you approved, and if you change it afterwards, it needs a new approval. An approval that isn't used ends after 24 hours.
- **Automatic** publishes without asking you, on the channels you tick. First you read what you agree to: which accounts, what kind of posts and how many. For the Support specialist, you also agree that problem reports start by themselves. Everywhere else, drafts still wait for you. Your agreement also covers work that starts by itself. If you agreed in a version before 0.5.0, agree once more. For automatic videos on YouTube and Mastodon you also choose who can see them, and until then they wait.

## What stays protected in automatic mode

- **Only where you agreed.** If the account or what it can do changes, your agreement ends, and drafts wait for you again.
- **Only where the platform allows it.** Some never can be automatic, as [the lists of platforms](#connect-a-platform) show.
- **Limits per hour and per day.** On GitHub, for example, that's 5 answers an hour and 20 a day. What's over it waits for its turn.
- **Anything unusual waits for you.** A stranger's comment can talk an AI into writing something it shouldn't. So a text waits for you first when it has one of these in it, and the draft says why:
  - A link that leads outside the project's own pages, or an address like that without `https://` in front. Its own pages are the pages of your connected accounts, the website your GitHub repository names, and the posts that are already out.
    - You can add up to 20 pages of your own, like your site or your game's page on itch.io. Links to everything below them are fine too. If automatic is on, Switchboard asks you to agree to each new page first.
  - A link to files, commits or raw files on GitHub, also in your own repository, because strangers can put things there. Links to its issues, pull requests, discussions and releases are fine.
  - A pointer to another project, such as `name/project#12`.
  - A mention of somebody other than the person it answers.
  - An e-mail address, or a phone number that starts with +.
  - A Bitcoin or Ethereum address, because money sent there can't be got back.
  - A path of this computer, or the name of a private repository.
  - HTML, except for simple formatting where the platform takes HTML.
  - Nearly the same words as a recent one.

  Titles, descriptions of pictures, and the texts and captions of a video are checked in the same way.
- **Pictures that can show something private wait for you.** That's every picture of a program's window, and of a page from a server on your computer (localhost), also when it's in a video.
- **Nothing old goes out.** What couldn't go out within 24 hours waits for you.
- **No second time.** Exactly the same post never goes out twice on a channel, and a comment gets one automatic answer.
- **No secrets.** A draft with something that looks like a key or a password is thrown away. One with a path or an address that only your computer knows waits for you.
- **It says it's automatic.** Switchboard adds the notice itself when a draft is handed in, so nobody in the studio can forget it. It's the last line: "Automated with Switchboard". For a video on YouTube, Switchboard turns on YouTube's own setting for AI instead. Under **Channels**, you can turn the notice off for each channel that can be automatic, except for Mastodon, which requires it. With hand picked, only drafts for Mastodon and DEV get it. What you write yourself never does.
- **It stops when something goes wrong.** After a failed post, or if it isn't clear whether one went out, automatic pauses on that channel until you click **Turn automatic on again**. Drafts you approve yourself still go out.
- **Stop everything** holds back all posts and answers, in every project, until you click **Allow sending again**. It also interrupts Claude's work on problem reports. Switchboard still reads what comes in. Then the drafts that are still approved go out.
- **The Log** has what went out, when, and whether you approved it or agreed to it beforehand.

None of this can take back a post. What's out stays out until you delete it on the platform. An AI can also get things wrong, so start with hand picked and read what it writes.

Switchboard encrypts the keys it keeps on this computer. It never shows them again and doesn't give them to anybody in the studio. If your system has no safe place for them, Switchboard doesn't connect any accounts. What strangers write is shown as plain text, and a link opens only after you've seen the whole address.

## Devlog videos

The Marketer can make a video about the latest work, without you filming anything. They choose pictures from your project, plan the scenes and put the finished video into a draft, with its thumbnail, captions, title and description.

- **What it looks like.** Up to 3 minutes, or up to 1 minute for a Short. Pictures, comparisons, lists and code, with text on the screen and music. There's no voice. Choose from five styles: clean, adventure, pixel, paper and loud.
- **Your computer makes it.** How long that takes depends on how fast it is. Nothing is uploaded until you approve the draft, or automatic mode allows it.
- **Change it, or make your own**, on the page **Videos**. Start from scratch or open one the Marketer made. Add and move scenes, and change the texts, pictures, style, music and thumbnail. A preview shows at once how each scene looks.
- **A changed video needs a new approval.** After a change, click **Make it again**. The draft gets the new video and waits for you, even if you had approved it before.
- **Captions on YouTube.** The captions of the scenes are uploaded with the video. They're marked as English unless you change **Language of the captions** in the draft, for example to `pt-BR`. If YouTube doesn't take them, the video is still out, and Switchboard tells you.
- **Limits.** The Marketer makes at most 10 a day for each project. Each one also uses your plan, because Claude plans it and looks at the result.
- **Tidying up.** Videos that no draft or post uses are deleted after 30 days, or earlier if a project has more than 3 GB of them. The ones in drafts and posts stay.

Watch a video before you approve it. Look for names, addresses or unfinished work in its pictures.

## When somebody reports a problem

Compare the report with the original on the page **Reports**. Then click **Let Claude work on it** or **Dismiss the report**. Claude works on a report you let through in a conversation of its own:

- **In a copy.** Git makes a separate copy of your project, and Claude works there. Your own files stay as they are.
- **It asks about everything it does.** What strangers write can try to give Claude orders. So Claude asks you before every command, change, connector and look at the web, whatever your settings say. These requests are marked **From a stranger's report**, and you can only allow them once. Read what you allow. When Claude waits for you, the report says **Needs you**. Click **Open the conversation** to answer.
- **You decide what gets in.** When the report says **Ready to look at**, click **Look at the changes** to see them file by file. Files with a warning are listed at the top, under **Look at this first**. Very large changes, such as more than 300 files, can't be shown or copied.
  - **Merge the changes** puts them into your current branch as one commit. Nothing is pushed. If they can't be merged, the window says why. Merging was only tested on Windows with git 2.55.
  - **Copy the changes** copies them as a patch, and you put them in yourself with `git apply`. Files that aren't text aren't in it.
  - **Drop the changes…** deletes the copy. Git keeps the changes as a commit for 30 days.
- **A few at a time.** At most 3 start in 24 hours for each project, and only one at a time. The others wait for their turn. They use your plan. **Pause reports** keeps new ones from starting, until you click **Go on with reports**. If one couldn't start, the page says why, and you can click **Try again**.
- **By themselves, if you agreed.** If the Support specialist is automatic and you agreed to it, reports start without waiting for you. Everything else stays the same: Claude asks, and nothing gets into your project by itself.

You need git 2.41 or newer, and your project has to be a git repository with at least one commit. The copy only has what's committed. Installed packages, files that git ignores, such as `.env`, and changes you haven't committed aren't in it, so some projects may not build there.

## What it can't protect against

Switchboard keeps your accounts, drafts and approvals in its own [data folder](DETAILS.md#where-data-lives). There are limits to how well it can guard them:

- **Other programs on your computer.** A program or a shell command that runs as the same Windows user can reach Switchboard's files. The encryption keeps out other users, not everything you run yourself.
- **A disguised command.** In a session where the studio works, Switchboard asks you when a command names its folder. That's a second barrier and not a wall. Sessions without the studio don't have this check. So look at what a command does before you allow it, and be careful with modes that allow everything.
- **Older copies of its files.** If you put back a backup, Switchboard doesn't know what went out since then, and can send a post again. Compare with your pages on the platforms afterwards.

If you ever doubt that a key is safe, revoke it on the platform. It stops working there, whoever has it.

## Connect a platform

There are 35 platforms: 12 you connect directly, 8 through a service, and 15 where you post by hand.

Click **Marketing & support** on the project's page, then **Channels**, and open the platform there. Each one has instructions with drawings: which page to open, what to click, and where to paste the result. It also says whether the platform is free or only works with something paid. You can show only the free ones.

### Directly

| Platform | What you need | What goes out | Automatic | Comments |
| --- | --- | --- | --- | --- |
| **Discord** | A webhook of your server | Posts | Yes | Can't be read or answered |
| **GitHub** | A fine-grained access token | Releases and answers | Yes | Issues and comments are read and answered |
| **YouTube** | A Google Cloud project with an OAuth client | Videos and answers | Yes | Read and answered |
| **Mastodon** | Your account | Posts, videos and answers | Yes | Posts that answer or mention you are read and answered |
| **WordPress** | An application password. On WordPress.com, that takes a paid plan with hosting features | Blog posts and answers | Yes | Read and answered |
| **Ghost** | A custom integration. The smallest plan on Ghost's own hosting has none | Blog posts | Yes | Can't be read or answered |
| **Telegram** | A channel, and a bot for each project | Posts, videos and answers | Yes | Read and answered, if the channel has a discussion group |
| **DeviantArt** | An application of your own there, of the type "Public" | Pictures and answers | No, you approve each one | Read and answered, on your 120 newest works |
| **Lemmy** | An account on a server with Lemmy 0.19, and its real password | Posts and answers | No, you approve each one | Answers to your posts and comments are read and answered |
| **DEV** | An API key | Articles | No, you approve each one | Read on your 30 newest articles. You answer there yourself |
| **Hashnode** | A blog with the paid Pro plan, and an access token | Blog posts | No, you approve each one | Read. You answer there yourself |
| **Vimeo** | An app of your own there and its access token. A free account has to ask for upload access first | Videos and answers | No, you approve each one | Read and answered, on your 100 newest videos |

"Yes" under "Automatic" means you can choose it. It stays off until you agree to it.

### Through Buffer or Zernio

One key from [Buffer](https://buffer.com) or [Zernio](https://zernio.com) connects several platforms. Connect the service under **Channels**, then choose which of its accounts the project uses.

| Platform | Automatic |
| --- | --- |
| **X**, **Facebook**, **Instagram**, **Threads**, **Bluesky** | Yes |
| **LinkedIn**, **TikTok**, **Pinterest** | No, you approve each one |

- Your posts, pictures and videos go through the service you choose. Approval, limits and **Stop everything** work as on any other channel.
- Both have a free plan for a few accounts. More accounts cost money, and Zernio charges for each post on X. Zernio may also want a payment method before it lets you post. Look at their prices before you start.
- Comments aren't read on Pinterest. Through Zernio, they aren't read on X and LinkedIn either.
- Disconnecting doesn't end the key. Delete it at the service as well.
- Without a service, you post on these platforms [by hand](#where-you-post-yourself). Bluesky can't be connected directly yet.

### Good to know

After you connect, Switchboard looks back 14 days for comments, then checks about every 10 minutes while it's open.

Pictures and videos can have hidden data in them, such as the place a phone wrote into them. Switchboard takes that out of pictures and GIFs, and out of MP4 and MOV videos. GPS tracks and other hidden tracks go, and so do subtitles inside the video file: add those as a file of their own. If something can't be taken out, the video isn't sent, and you see why. **Other kinds of video, such as WebM and AVI, aren't checked.** Hidden data in them goes out with them, so use MP4 if you're not sure.

**Discord.** Use a webhook of your server. The Marketer and the Support specialist each need one, so they can write in different channels. A post can have up to ten pictures, or nine and a video of up to 20 MB. Forum channels don't work. Whoever has the address can post in that channel, so keep it like a password.

**GitHub.** The token needs **Issues: read and write**. For releases it also needs **Contents: read and write**. That can change your code as well, so leave it out if you don't need releases. Without a token, Switchboard can only read a public repository. It doesn't read code reviews or discussions. A release needs a tag that's already on GitHub, and can't have files attached.

**YouTube.** Your Google Cloud project can be "External" and in "Testing", with your own account as a test user. Google then ends the sign-in after 7 days, and you sign in again. To only read comments, an API key and your channel's @handle are enough. You choose who can see each video. You write community posts yourself, because YouTube doesn't let apps do that yet.

**Mastodon.** Read the rules of your server first: some don't want advertising or bots. A post can have up to four pictures, or one video as MP4 or MOV. Private messages aren't read. Every text by the studio ends with "Automated with Switchboard. This text was written by an AI.", and you can't turn that off.

**WordPress.** If **Application Passwords** isn't in your profile, the site has no https or has them turned off. To publish posts, your user must be allowed to publish. Comments that still wait to be allowed aren't read. A post can only use tags your site already has.

**Ghost.** Posts only appear on the site. They're never sent out as a newsletter.

**Telegram.** Make a new bot for each project, and don't use it in any other program. To read and answer comments, the channel needs a discussion group with the bot as an administrator. If you add the group later, connect again. Telegram keeps comments for 24 hours, so Switchboard misses some if it's closed for longer. Next to a picture or video, a text can only have 1,024 characters. A video has to be an MP4 of up to 50 MB.

**DeviantArt.** Its rules say nothing about automatic posts, and they forbid artificial comments. A post is one picture with a title and a description. Before you can approve it, it has to say whether the picture was made with AI and whether it's mature content. The picture goes to your Sta.sh first. If DeviantArt then refuses it, it stays there until you delete it. DeviantArt asks you to sign in again every three months.

**Lemmy.** Lemmy has no app passwords, so Switchboard needs the real one. Make a separate account for this, with a password you use nowhere else. Switchboard sends the password to your server once, to sign in, and doesn't keep it. It keeps the sign-in instead, encrypted on this computer. Read the rules of your server and of the communities. If your server wants accounts like this marked as a bot, set that mark there yourself. A post goes to one community, with a text and a link if you like, but no pictures. Private messages aren't read.

**DEV.** Read every article properly before you approve it, because DEV wants a person to check every text by an AI. DEV also doesn't allow articles an AI helped with to promote a business, a program or a course, not even your own. So write about how you built something and what others can learn from it. Readers see DEV's own AI label. For what the Marketer writes, **Fully Autonomous** is already selected, and only you can change that. The text itself also ends with "Automated with Switchboard. This text was written by an AI." Pictures can't be uploaded, but you can give the address of a cover picture that's online already.

**Hashnode.** You have to be the blog's owner or an editor. The token can change and delete everything on your blog, so give it to nobody else. Hashnode allows texts by an AI only if a person has reviewed them and takes responsibility. It counts posts as spam if they come automatically or in bulk, or are mainly there to promote something. It has no AI label of its own, so with **Hand picked**, add a line yourself if readers should know. A post can have up to 15 tags, written with letters, digits and hyphens, like `cpp` for C++. Pictures can't be uploaded, but you can give the address of a cover picture. If the post is on your own site too, give its address there as the original.

**Vimeo.** Upload access for a free account can take Vimeo five working days. The token needs **Private**, **Upload** and **Edit**, and **Interact** to answer comments. **Everybody with the link** needs a paid plan. Vimeo wants a label on videos that look real but were altered or made with AI. You can only set it on Vimeo itself, so such a video can only go up for **Only you** first. Set the label there, then open the video to others. Captions have to be added on Vimeo too.

## Where you post yourself

These are ArtStation, Behance, Game Jolt, Hacker News, Indie Hackers, IndieDB, itch.io, ModDB, Newgrounds, Odysee, Product Hunt, Reddit, Steam, Tumblr and Twitch. X, LinkedIn, Facebook, Instagram, Threads, TikTok and Pinterest work this way too, if you use neither Buffer nor Zernio.

There's nothing to connect. Approve the draft, then click **Open the page** and **Copy the text**, and paste it there. Click **I posted it** when you're done. Every platform has rules of its own about advertising and AI, and you're responsible for what goes out in your name.

- **Hacker News** only has a checklist, because it doesn't want texts by an AI.
- **Pinterest:** a Pin needs a picture or a video. If AI made or changed it, turn on **Mark as AI-Modified**.
- **Facebook and Instagram:** Meta requires you to say when a realistic picture, video or sound was made or changed a lot with AI. The checklists remind you. A post on Instagram needs a picture or a video.
