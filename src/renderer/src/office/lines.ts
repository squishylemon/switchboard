/** What people in the office say. Only words here: who says what, and when, is up to the simulation. */
import type { Trait } from '../../../shared/office'

/* ---------- Helpers ---------- */

/** What goes into the gaps. {n} is a number or an amount that's already written out, such as "120M". */
export interface Values { name?: string; other?: string; job?: string; file?: string; why?: string; n?: string | number }

/** Fill in {name}, {other}, {job}, {file}, {why} and {n}. A gap without a value stays, so it gets noticed. */
export const fill = (text: string, values: Values): string => text.replace(/\{(\w+)\}/g, (gap, key) => String(values[key as keyof Values] ?? gap))

/** The gaps a text has, to leave out lines there's no value for. */
export const gapsOf = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])

/* ---------- Conversations ---------- */

/** Who speaks, and what they say. */
export type Turn = [speaker: 0 | 1, text: string]
export type Stage = 'strangers' | 'colleagues' | 'friends' | 'rivals'

/** When a conversation fits. Everything that's there has to be true. */
export interface Needs {
  /** Speaker 0 has one of these traits. */
  first?: Trait[]
  /** Speaker 1 has one of these traits. */
  second?: Trait[]
  /** How well they know each other. */
  stage?: Stage[]
  /** 'done' and 'failed': speaker 0's last job, {job}. 'shared': both changed {file}. */
  work?: 'done' | 'failed' | 'shared'
  /** Only before noon by the player's clock. */
  morning?: true
}

export interface Talk {
  id: string
  topic: 'coffee' | 'games' | 'books' | 'cats' | 'music' | 'food' | 'night' | 'sport' | 'plants' | 'desk' | 'jokes' | 'any' | 'strangers' | 'friends' | 'rivals' | 'work'
  needs?: Needs
  turns: Turn[]
}

/**
 * {name} is speaker 0 and {other} is speaker 1. A bubble holds two lines of about 18 characters, so a long
 * {job} gets cut off with an ellipsis. That’s why it mostly comes last.
 */
export const TALKS: Talk[] = [
  // Coffee and tea
  { id: 'coffee-count', topic: 'coffee', needs: { second: ['coffee'] }, turns: [[0, 'Is that your third cup?'], [1, 'Third since when?'], [0, 'Since you came in'], [1, 'Then no. Fifth']] },
  { id: 'coffee-tea-war', topic: 'coffee', needs: { first: ['coffee'], second: ['tea'] }, turns: [[0, 'Tea is just hot leaf water'], [1, 'And coffee is burnt bean water'], [0, 'You make it sound delicious']] },
  { id: 'coffee-decaf', topic: 'coffee', needs: { first: ['coffee'] }, turns: [[0, 'Somebody bought decaf'], [1, 'That was me. It’s healthier'], [0, 'For whom?']] },
  { id: 'tea-steep', topic: 'coffee', needs: { first: ['tea'] }, turns: [[0, 'Four minutes. Not three'], [1, 'I just leave the bag in'], [0, 'I’ll pretend I didn’t hear that']] },
  { id: 'coffee-first', topic: 'coffee', needs: { second: ['coffee'] }, turns: [[0, 'Got a minute?'], [1, 'Have I had coffee yet?'], [0, 'I don’t know'], [1, 'Then no']] },
  // Games
  { id: 'games-one-more', topic: 'games', needs: { first: ['gamer'] }, turns: [[0, 'I played one more round'], [1, 'And then?'], [0, 'Then the birds were singing']] },
  { id: 'games-boss', topic: 'games', needs: { first: ['gamer'], second: ['gamer'] }, turns: [[0, 'Still stuck on that boss?'], [1, 'Forty tries'], [0, 'Did you try dodging?'], [1, 'Forty-one, then']] },
  { id: 'games-easy', topic: 'games', needs: { second: ['gamer'] }, turns: [[0, 'I play on easy mode'], [1, 'Good. Games are for fun'], [0, 'I expected a lecture'], [1, 'That’s on hard mode']] },
  { id: 'games-retro', topic: 'games', needs: { first: ['retro'], second: ['gamer'] }, turns: [[0, 'My console starts in a second'], [1, 'Mine is updating'], [0, 'Since when?'], [1, 'Since Tuesday']] },
  { id: 'games-chess', topic: 'games', turns: [[0, 'Do you play chess?'], [1, 'I know how the horse moves'], [0, 'The knight'], [1, 'So you know it, too!']] },
  // Books
  { id: 'books-film', topic: 'books', needs: { first: ['books'] }, turns: [[0, 'The book was better'], [1, 'It was a cookbook'], [0, 'And the film had no recipes']] },
  { id: 'books-pile', topic: 'books', needs: { first: ['books'], second: ['books'] }, turns: [[0, 'I bought three new books'], [1, 'Did you finish the last three?'], [0, 'That’s a different hobby']] },
  { id: 'books-ending', topic: 'books', needs: { second: ['books'] }, turns: [[0, 'How does it end?'], [1, 'I won’t tell you'], [0, 'That bad?'], [1, 'That good']] },
  { id: 'books-manual', topic: 'books', turns: [[0, 'Read anything good lately?'], [1, 'The manual'], [0, 'Really? Who does that?'], [1, 'It explains a lot']] },
  // Cats
  { id: 'cats-keyboard', topic: 'cats', needs: { first: ['cats'] }, turns: [[0, 'The cat wrote some code'], [1, 'Any good?'], [0, 'Too many semicolons'], [1, 'I’ve seen worse']] },
  { id: 'cats-chair', topic: 'cats', turns: [[0, 'The cat’s in your chair'], [1, 'So where do I sit?'], [0, 'You don’t. That’s the rule']] },
  { id: 'cats-boss', topic: 'cats', needs: { second: ['cats'] }, turns: [[0, 'Who’s in charge here?'], [1, 'Officially or really?'], [0, 'Really'], [1, 'Four legs, whiskers']] },
  { id: 'cats-dog', topic: 'cats', needs: { first: ['cats'] }, turns: [[0, 'Cats or dogs?'], [1, 'Is this a test?'], [0, 'The cat is listening'], [1, 'Cats']] },
  // Music
  { id: 'music-loud', topic: 'music', needs: { second: ['music'] }, turns: [[0, 'What are you listening to?'], [1, 'What?'], [0, 'What are you… never mind'], [1, 'Yes, it’s great!']] },
  { id: 'music-ear', topic: 'music', turns: [[0, 'That song’s stuck in my head'], [1, 'Which one?'], [0, 'Da da dum, da da…'], [1, 'Great. Now I have it']] },
  { id: 'music-old', topic: 'music', needs: { first: ['music'], second: ['retro'] }, turns: [[0, 'I have it on vinyl'], [1, 'I have it on cassette'], [0, 'Does it still play?'], [1, 'After some work with a pencil']] },
  { id: 'music-quiet', topic: 'music', needs: { first: ['music'], second: ['quiet'] }, turns: [[0, 'What’s your favourite song?'], [1, '…'], [0, 'I don’t know that one'], [1, 'It’s this one. Listen']] },
  // Food
  { id: 'food-lunch', topic: 'food', needs: { first: ['foodie'] }, turns: [[0, 'What’s for lunch?'], [1, 'You just had breakfast'], [0, 'So there’s time to plan']] },
  { id: 'food-fridge', topic: 'food', turns: [[0, 'Somebody ate my yoghurt'], [1, 'The one with your name on it?'], [0, 'How do you know that?'], [1, '…It was a good yoghurt']] },
  { id: 'food-cook', topic: 'food', needs: { second: ['foodie'] }, turns: [[0, 'I made pasta yesterday'], [1, 'Which sauce?'], [0, 'Ketchup'], [1, 'I need to sit down']] },
  { id: 'food-pizza', topic: 'food', turns: [[0, 'Pineapple on pizza?'], [1, 'Yes. And I’m not sorry'], [0, 'I respect the honesty']] },
  { id: 'food-diet', topic: 'food', needs: { first: ['sporty'], second: ['foodie'] }, turns: [[0, 'I had a salad today'], [1, 'As a side?'], [0, 'As lunch'], [1, 'Do you need to talk?']] },
  // Night owls
  { id: 'night-morning', topic: 'night', needs: { morning: true, second: ['night'] }, turns: [[0, 'Good morning!'], [1, 'That’s two claims at once'], [0, 'Rough night?'], [1, 'Great night. Rough morning']] },
  { id: 'night-both', topic: 'night', needs: { first: ['night'], second: ['night'] }, turns: [[0, 'When did you go to bed?'], [1, 'Today'], [0, 'Same here']] },
  { id: 'night-runner', topic: 'night', needs: { first: ['sporty'], second: ['night'] }, turns: [[0, 'I was up at five to run'], [1, 'I was up at five, too'], [0, 'You run?'], [1, 'No. I hadn’t gone to bed']] },
  // Sport and plants
  { id: 'sport-stairs', topic: 'sport', needs: { first: ['sporty'] }, turns: [[0, 'I took the stairs today'], [1, 'We’re on the ground floor'], [0, 'I took them twice']] },
  { id: 'sport-bike', topic: 'sport', needs: { second: ['sporty'] }, turns: [[0, 'Do you ever sit still?'], [1, 'I tried it once'], [0, 'And?'], [1, 'Longest two minutes ever']] },
  { id: 'plants-talk', topic: 'plants', needs: { first: ['plants'] }, turns: [[0, 'I talk to my plants'], [1, 'Do they answer?'], [0, 'No. They’re good listeners']] },
  { id: 'plants-water', topic: 'plants', needs: { second: ['plants'] }, turns: [[0, 'I think my cactus is dead'], [1, 'How often do you water it?'], [0, 'Every day'], [1, 'You drowned a cactus']] },
  // Desks and jokes
  { id: 'desk-mess', topic: 'desk', needs: { first: ['neat'], second: ['messy'] }, turns: [[0, 'Is there a desk under there?'], [1, 'There was in spring'], [0, 'May I tidy up?'], [1, 'You’d upset the balance']] },
  { id: 'desk-minimal', topic: 'desk', needs: { second: ['minimal'] }, turns: [[0, 'Did we get burgled?'], [1, 'No, that’s my desk'], [0, 'It’s empty'], [1, 'Thank you']] },
  { id: 'desk-figures', topic: 'desk', needs: { first: ['collector'] }, turns: [[0, 'Please don’t touch the robot'], [1, 'Is it rare?'], [0, 'It’s posed'], [1, 'So am I. Nobody notices']] },
  { id: 'desk-retro', topic: 'desk', needs: { second: ['retro'] }, turns: [[0, 'Does that old thing work?'], [1, 'Since 1987'], [0, 'What does it do?'], [1, 'It hums. Beautifully']] },
  { id: 'joke-udp', topic: 'jokes', needs: { first: ['joker'] }, turns: [[0, 'Want to hear a UDP joke?'], [1, 'Sure'], [0, 'You may not get it']] },
  { id: 'joke-knock', topic: 'jokes', needs: { first: ['joker'] }, turns: [[0, 'Race condition'], [1, 'What?'], [0, 'Knock knock']] },
  { id: 'joke-binary', topic: 'jokes', needs: { first: ['joker'] }, turns: [[0, 'There are 10 kinds of people'], [1, 'I know that one'], [0, 'Which kind are you?'], [1, 'The kind that leaves']] },
  { id: 'joke-dark', topic: 'jokes', needs: { first: ['joker'] }, turns: [[0, 'Why do coders like dark mode?'], [1, 'Because light attracts bugs'], [0, 'You could’ve let me finish']] },
  // Anything
  { id: 'any-friday', topic: 'any', turns: [[0, 'Is it Friday yet?'], [1, 'In a way'], [0, 'In which way?'], [1, 'If you don’t check']] },
  { id: 'any-weather', topic: 'any', turns: [[0, 'Nice weather today'], [1, 'Is it? I’ve seen my screen'], [0, 'And how was that?'], [1, 'Partly cloudy']] },
  { id: 'any-printer', topic: 'any', turns: [[0, 'The printer hates me'], [1, 'It hates everybody'], [0, 'It printed yours'], [1, 'I say please']] },
  { id: 'any-meeting', topic: 'any', needs: { second: ['social'] }, turns: [[0, 'Was that a meeting?'], [1, 'No, just a nice chat'], [0, 'It had an agenda'], [1, 'A nice agenda']] },
  { id: 'any-quiet', topic: 'any', needs: { first: ['quiet'], second: ['quiet'] }, turns: [[0, '…'], [1, '…'], [0, 'Good talk']] },
  // Strangers
  { id: 'new-hello', topic: 'strangers', needs: { stage: ['strangers'] }, turns: [[0, 'Hi, I’m {name}'], [1, '{other}. Nice to meet you'], [0, 'Where’s the coffee?'], [1, 'We’ll get along fine']] },
  { id: 'new-lost', topic: 'strangers', needs: { stage: ['strangers'] }, turns: [[0, 'Have you been here long?'], [1, 'Long enough to know the fridge'], [0, 'Any tips?'], [1, 'Write your name on things']] },
  { id: 'new-name', topic: 'strangers', needs: { stage: ['strangers'] }, turns: [[0, 'It’s {other}, right?'], [1, 'Right! And you’re…'], [0, '{name}'], [1, 'I knew that. Almost']] },
  { id: 'new-desk', topic: 'strangers', needs: { stage: ['strangers'] }, turns: [[0, 'Which desk is yours?'], [1, 'The one with the crumbs'], [0, 'That narrows it down'], [1, 'Not really']] },
  // Friends
  { id: 'friend-mug', topic: 'friends', needs: { stage: ['friends'] }, turns: [[0, 'You look tired'], [1, 'You always say that'], [0, 'I brought you a drink'], [1, 'You’re the best, {name}']] },
  { id: 'friend-film', topic: 'friends', needs: { stage: ['friends'] }, turns: [[0, 'Film night on Saturday?'], [1, 'Only if I pick'], [0, 'You picked last time'], [1, 'And wasn’t it great?'], [0, 'It had subtitles for whales']] },
  { id: 'friend-desk', topic: 'friends', needs: { stage: ['friends'] }, turns: [[0, 'I saved you the good chair'], [1, 'The one that doesn’t squeak?'], [0, 'That very one'], [1, 'I owe you lunch']] },
  { id: 'friend-lottery', topic: 'friends', needs: { stage: ['friends'] }, turns: [[0, 'If we won the lottery…'], [1, 'I’d still come in'], [0, 'Really?'], [1, 'To tell everybody']] },
  // Rivals
  { id: 'rival-watch', topic: 'rivals', needs: { stage: ['rivals'] }, turns: [[0, 'Do you always work that slowly?'], [1, 'I do mine properly'], [0, 'Is that what slow is called?']] },
  { id: 'rival-parking', topic: 'rivals', needs: { stage: ['rivals'] }, turns: [[0, 'You’re in my parking space'], [1, 'I don’t see a name on it'], [0, 'You will tomorrow']] },
  { id: 'rival-truce', topic: 'rivals', needs: { stage: ['rivals'] }, turns: [[0, 'Your last job wasn’t bad'], [1, 'Was that a compliment?'], [0, 'Don’t tell anybody'], [1, 'Yours was fine, too']] },
  { id: 'rival-pool', topic: 'rivals', needs: { stage: ['rivals'] }, turns: [[0, 'I let you win last time'], [1, 'You broke the cue, {name}'], [0, 'Out of kindness']] },
  // Work
  { id: 'done-simple', topic: 'work', needs: { work: 'done' }, turns: [[0, 'I’m done with my job!'], [1, 'Which one was it?'], [0, '{job}'], [1, 'Nice. On to the next']] },
  { id: 'done-tea', topic: 'work', needs: { work: 'done' }, turns: [[0, 'Finished! What a job'], [1, 'Was it hard?'], [0, 'Only the middle'], [1, 'It’s always the middle']] },
  { id: 'done-friends', topic: 'work', needs: { work: 'done', stage: ['friends', 'colleagues'] }, turns: [[1, 'You look happy, {name}'], [0, 'My job’s off the list'], [1, 'High five!'], [0, 'High five!']] },
  { id: 'done-rivals', topic: 'work', needs: { work: 'done', stage: ['rivals'] }, turns: [[0, 'Done. In case you wondered'], [1, 'I didn’t'], [0, 'I’m done anyway']] },
  { id: 'failed-kind', topic: 'work', needs: { work: 'failed' }, turns: [[1, 'You all right?'], [0, 'My last job didn’t work out'], [1, 'Happens to all of us'], [0, 'Thanks. I needed that']] },
  { id: 'failed-snack', topic: 'work', needs: { work: 'failed', stage: ['friends'] }, turns: [[0, 'That job went wrong'], [1, 'Want to talk about it?'], [0, 'No'], [1, 'Want a biscuit?'], [0, 'Yes']] },
  { id: 'failed-duck', topic: 'work', needs: { work: 'failed' }, turns: [[0, 'I even asked the rubber duck'], [1, 'What did it say?'], [0, 'It looked disappointed']] },
  { id: 'failed-rival', topic: 'work', needs: { work: 'failed', stage: ['rivals'] }, turns: [[1, 'I heard about your job'], [0, 'Go on. Say it'], [1, 'No. That one was nasty'], [0, '…Thanks']] },
  { id: 'shared-hands', topic: 'work', needs: { work: 'shared' }, turns: [[0, 'Were you in {file}, too?'], [1, 'Yes. Was that you as well?'], [0, 'Small world'], [1, 'Small file']] },
  { id: 'shared-care', topic: 'work', needs: { work: 'shared' }, turns: [[0, 'We both changed {file}'], [1, 'Shall we compare notes?'], [0, 'You bring the snacks']] },
  { id: 'shared-rival', topic: 'work', needs: { work: 'shared', stage: ['rivals'] }, turns: [[0, 'Who’s been in {file}?'], [1, 'Me. You’re welcome'], [0, 'I was in there, too'], [1, 'I noticed']] },
  { id: 'shared-friends', topic: 'work', needs: { work: 'shared', stage: ['friends'] }, turns: [[0, 'You were in {file}!'], [1, 'So were you!'], [0, 'We should get a room in there'], [1, 'With a kettle']] }
]

/* ---------- What they remember about each other ---------- */

/**
 * Something speaker 1 tells speaker 0 (`tell`). Speaker 0 then knows it about them, and brings it up
 * another day (`followUp`, the same two people in the same places).
 */
export interface Fact {
  id: string
  /** For a list of what somebody knows, after their name: "Mia: has a parrot". */
  note: string
  /** Somebody has only one fact of a group: one favourite game, one plan at a time. */
  group: 'game' | 'pet' | 'plan' | 'hobby' | 'food' | 'past' | 'quirk'
  /** 'plan': bring it up once, a day or more later, when it's over. 'any': whenever, more than once. */
  later: 'plan' | 'any'
  needs?: Needs
  tell: Turn[]
  followUp: Turn[]
}

export const FACTS: Fact[] = [
  // Favourite games
  { id: 'game-tetris', note: 'plays falling blocks', group: 'game', later: 'any', tell: [[0, 'What’s your favourite game?'], [1, 'The one with falling blocks'], [0, 'A classic'], [1, 'I pack my fridge like that']], followUp: [[0, 'How’s the block stacking?'], [1, 'I dream of long thin ones'], [0, 'They never come'], [1, 'They never come']] },
  { id: 'game-farm', note: 'runs a farm in a game', group: 'game', later: 'any', tell: [[0, 'What do you play at home?'], [1, 'I have a farm. In a game'], [0, 'What do you grow?'], [1, 'Pumpkins. And debts']], followUp: [[0, 'How are the pumpkins?'], [1, 'I bought a second cow'], [0, 'What’s it called?'], [1, 'Second Cow']] },
  { id: 'game-racing', note: 'loves racing games', group: 'game', later: 'any', tell: [[0, 'What do you like to play?'], [1, 'Racing games'], [0, 'Are you good at them?'], [1, 'The walls say yes']], followUp: [[0, 'Won any races lately?'], [1, 'Second place!'], [0, 'Out of how many?'], [1, 'Let’s not get into that']] },
  { id: 'game-board', note: 'collects board games', group: 'game', later: 'any', needs: { second: ['collector', 'gamer', 'social'] }, tell: [[0, 'Do you play board games?'], [1, 'I own sixty'], [0, 'How many have you played?'], [1, 'Four. They’re very good']], followUp: [[0, 'Any new board games?'], [1, 'One with tiny sheep'], [0, 'I’m in. When?'], [1, 'Once I’ve read the rules']] },
  { id: 'game-chess', note: 'plays chess by post', group: 'game', later: 'any', needs: { second: ['books', 'quiet', 'retro'] }, tell: [[0, 'What do you do for fun?'], [1, 'I play chess by post'], [0, 'How long does a game take?'], [1, 'Ask me in March']], followUp: [[0, 'Any chess in the post?'], [1, 'Yes! He took my bishop'], [0, 'What now?'], [1, 'Now I buy a stamp']] },
  // Pets
  { id: 'pet-parrot', note: 'has a parrot', group: 'pet', later: 'any', tell: [[0, 'Do you have any pets?'], [1, 'A parrot'], [0, 'Does it talk?'], [1, 'Only during calls']], followUp: [[0, 'How’s your parrot?'], [1, 'It learned my ringtone'], [0, 'Oh no'], [1, 'I answer it every time']] },
  { id: 'pet-tortoise', note: 'has a tortoise', group: 'pet', later: 'any', tell: [[0, 'Any pets at home?'], [1, 'A tortoise called Turbo'], [0, 'Is he fast?'], [1, 'For a tortoise? No']], followUp: [[0, 'What’s Turbo up to?'], [1, 'He crossed the kitchen'], [0, 'Today?'], [1, 'This week']] },
  { id: 'pet-dog', note: 'has a dog that steals socks', group: 'pet', later: 'any', tell: [[0, 'Your socks don’t match'], [1, 'My dog steals them'], [0, 'Only the left ones?'], [1, 'He has a system']], followUp: [[0, 'Did the dog get your socks?'], [1, 'He moved on to shoes'], [0, 'Both of them?'], [1, 'Only the left ones']] },
  { id: 'pet-cats', note: 'has two cats, Tab and Space', group: 'pet', later: 'any', needs: { second: ['cats'] }, tell: [[0, 'Do you have cats at home?'], [1, 'Two. Tab and Space'], [0, 'Do they get along?'], [1, 'They’ll never agree']], followUp: [[0, 'How are Tab and Space?'], [1, 'They fight about the sofa'], [0, 'Who’s winning?'], [1, 'Tab. She’s wider']] },
  { id: 'pet-fish', note: 'has a goldfish called Buffer', group: 'pet', later: 'any', tell: [[0, 'Any pets?'], [1, 'A goldfish called Buffer'], [0, 'Why Buffer?'], [1, 'He overflowed once']], followUp: [[0, 'How’s Buffer?'], [1, 'Going round in circles'], [0, 'Aren’t we all?']] },
  // Plans
  { id: 'plan-climbing', note: 'is going climbing', group: 'plan', later: 'plan', needs: { second: ['sporty'] }, tell: [[0, 'Any plans for your day off?'], [1, 'Climbing, up in the hills'], [0, 'On purpose?'], [1, 'With a rope and everything']], followUp: [[0, 'How was the climbing trip?'], [1, 'Great view from the top'], [0, 'And getting down?'], [1, 'Faster than planned']] },
  { id: 'plan-concert', note: 'is going to a concert', group: 'plan', later: 'plan', needs: { second: ['music', 'social'] }, tell: [[0, 'You’re in a good mood'], [1, 'I have concert tickets!'], [0, 'Who’s playing?'], [1, 'My cousin. On the triangle']], followUp: [[0, 'How was the concert?'], [1, 'She hit it twice'], [0, 'Was that all?'], [1, 'Perfectly, both times']] },
  { id: 'plan-camping', note: 'is going camping', group: 'plan', later: 'plan', tell: [[0, 'Doing anything nice soon?'], [1, 'Camping! No signal at all'], [0, 'And you’re happy about that?'], [1, 'Ask me when I’m back']], followUp: [[0, 'How was camping?'], [1, 'It rained in the tent'], [0, 'On the tent?'], [1, 'In']] },
  { id: 'plan-cake', note: 'is baking a three-storey cake', group: 'plan', later: 'plan', needs: { second: ['foodie', 'messy', 'social'] }, tell: [[0, 'What’s that drawing?'], [1, 'A cake. Three floors'], [0, 'Does it have a lift?'], [1, 'It does now']], followUp: [[0, 'How did the cake turn out?'], [1, 'One floor. Very wide'], [0, 'What happened?'], [1, 'The lift']] },
  { id: 'plan-moving', note: 'is moving house', group: 'plan', later: 'plan', tell: [[0, 'What are the boxes for?'], [1, 'I’m moving house'], [0, 'Do you need a hand?'], [1, 'I need a van and a miracle']], followUp: [[0, 'How’s the new place?'], [1, 'Lovely. I live in boxes'], [0, 'Did you find the kettle?'], [1, 'It’s in the last one']] },
  { id: 'plan-shelf', note: 'is putting up a shelf', group: 'plan', later: 'plan', tell: [[0, 'Big plans tonight?'], [1, 'I’m putting up a shelf'], [0, 'Have you done that before?'], [1, 'I’ve watched a video']], followUp: [[0, 'Is the shelf up?'], [1, 'It was'], [0, 'Was?'], [1, 'It’s a bench now']] },
  { id: 'plan-stars', note: 'is staying up for shooting stars', group: 'plan', later: 'plan', needs: { second: ['night', 'quiet'] }, tell: [[0, 'Why the big flask?'], [1, 'Shooting stars tonight'], [0, 'What will you wish for?'], [1, 'Clear skies']], followUp: [[0, 'Did you see shooting stars?'], [1, 'Seven! And a hedgehog'], [0, 'Was it shooting, too?'], [1, 'It was in no hurry']] },
  // Hobbies
  { id: 'hobby-band', note: 'plays bass in a band', group: 'hobby', later: 'any', needs: { second: ['music'] }, tell: [[0, 'You tap on everything'], [1, 'I play bass in a band'], [0, 'What’s the band called?'], [1, 'Null and the Pointers']], followUp: [[0, 'How’s the band?'], [1, 'We learned a second song'], [0, 'Is it good?'], [1, 'It’s the first one, faster']] },
  { id: 'hobby-tomatoes', note: 'grows giant tomatoes', group: 'hobby', later: 'any', needs: { second: ['plants', 'foodie'] }, tell: [[0, 'Is that soil on your sleeve?'], [1, 'I grow giant tomatoes'], [0, 'How giant?'], [1, 'One has its own chair']], followUp: [[0, 'How are the giant tomatoes?'], [1, 'I lost one'], [0, 'I’m sorry'], [1, 'It was delicious']] },
  { id: 'hobby-novel', note: 'is writing a novel', group: 'hobby', later: 'any', needs: { second: ['books', 'night', 'quiet'] }, tell: [[0, 'What do you do after work?'], [1, 'I’m writing a novel'], [0, 'What’s it about?'], [1, 'Somebody writing a novel']], followUp: [[0, 'How’s the novel going?'], [1, 'I cut a chapter'], [0, 'How many are left?'], [1, 'None']] },
  { id: 'hobby-radio', note: 'repairs old radios', group: 'hobby', later: 'any', needs: { second: ['retro', 'neat'] }, tell: [[0, 'What’s in the box?'], [1, 'An old radio. I repair them'], [0, 'Do they work after that?'], [1, 'They crackle with joy']], followUp: [[0, 'Did you fix that radio?'], [1, 'It gets one station now'], [0, 'Which one?'], [1, 'Polka. Only polka']] },
  // Food, the past, and quirks
  { id: 'food-dumplings', note: 'makes the best dumplings', group: 'food', later: 'any', tell: [[0, 'What’s your favourite food?'], [1, 'My gran’s dumplings'], [0, 'Do you have the recipe?'], [1, 'She says “enough flour”']], followUp: [[0, 'Made any dumplings lately?'], [1, 'Forty on Sunday'], [0, 'And you brought us some?'], [1, 'I ate forty on Sunday']] },
  { id: 'food-mint', note: 'can’t stand mint chocolate', group: 'food', later: 'any', tell: [[0, 'Mint chocolate?'], [1, 'No! That’s toothpaste'], [0, 'So more for me?'], [1, 'Brush well']], followUp: [[0, 'I got you some chocolate'], [1, 'Is it mint?'], [0, 'No. I remembered'], [1, 'You’re a true colleague']] },
  { id: 'past-circus', note: 'used to work in a circus', group: 'past', later: 'any', needs: { second: ['joker', 'sporty', 'social'] }, tell: [[0, 'What did you do before this?'], [1, 'I juggled in a circus'], [0, 'Why did you stop?'], [1, 'I dropped out']], followUp: [[0, 'Do you miss the circus?'], [1, 'Sometimes'], [0, 'What do you miss most?'], [1, 'One car for the whole team']] },
  { id: 'past-lighthouse', note: 'grew up in a lighthouse', group: 'past', later: 'any', tell: [[0, 'Where did you grow up?'], [1, 'In a lighthouse'], [0, 'What was that like?'], [1, 'Round']], followUp: [[0, 'Been back to the lighthouse?'], [1, 'Last month. It’s still on'], [0, 'Did you put up a picture?'], [1, 'On a round wall? We tried']] },
  { id: 'quirk-lift', note: 'is afraid of lifts', group: 'quirk', later: 'any', tell: [[0, 'Are you scared of anything?'], [1, 'Lifts'], [0, 'We don’t have one'], [1, 'That’s why I applied']], followUp: [[0, 'I was in a lift yesterday'], [1, 'Don’t tell me'], [0, 'It stopped'], [1, 'I said don’t tell me!']] }
]

/* ---------- Awards ---------- */

export const AWARDS = {
  /** Whoever has the most awards, any time. */
  proud: ['My shelf is getting full', 'Do you want my autograph?', 'I’d thank you, but it was me', 'Careful, that’s a winner’s mug', 'I could do that blindfolded', 'Remind me, who won again?', 'They should name a room after me', 'I dust them every morning', 'Some of us have it', 'It’s lonely at the top', 'You may walk beside me', 'I’m also very humble'],
  /** The same person, in front of the award board. */
  proudBoard: ['Me, me, and oh, me again', 'What a handsome name', 'We’ll need a bigger board', 'I’d vote for me, too', 'My best side, that board', 'Look, {n} of them!', 'I never get tired of this', 'Is there room for one more?'],
  /** At the board, with no awards. */
  sad: ['Not one with my name…', 'Maybe next time', 'I thought I did well…', 'Even the cat has a photo', 'I’m fine. It’s the dust', 'Did they forget me?', 'I had a speech ready…', 'It’s only a board…', 'Always clapping, never winning', 'Mum will ask again…'],
  /** With tears. */
  cry: ['*sniff*', 'Waaah…', 'I’m not crying…', 'Does anybody have a tissue?', 'I just want one…', 'It’s so shiny…', 'Don’t look at me', 'I need a moment…'],
  /** Just won one. */
  win: ['Me? Really?', 'I won! I actually won!', 'I’d like to thank my chair', 'Is it real gold?', 'This goes next to my monitor', 'I didn’t prepare a speech', 'Best day ever!', 'Somebody take a picture!', 'I’m calling my mum', 'Thank you! Thank you!', 'It’s heavier than I thought', 'Wait, is that my name?'],
  /** Won one, and expected it. */
  winProud: ['Finally, some taste', 'About time', 'I cleared a spot already', 'Another one? Well, all right', 'Nobody’s surprised, right?', 'The speech has four parts', 'I’ll allow applause', 'Put it with the others'],
  /** To the winner, {other}. */
  congratulate: ['Congratulations, {other}!', 'Well deserved!', 'Speech! Speech!', 'I knew it’d be you', 'Drinks are on you, then', 'Nice one, {other}!', 'Can I hold it?', 'Three cheers for {other}!', 'You earned that', 'Teach me your ways'],
  /** To the winner, from a rival. */
  congratulateRival: ['Well done. I suppose', 'Enjoy it while it lasts', 'I was a close second', 'Next one’s mine', 'It’s smaller than I expected', 'Even I would’ve voted for you', 'Fine. That was good work', 'I’m clapping. Look'],
  /** To somebody who’s sad at the board. */
  comfort: ['You’ll get one, {other}', 'I’d give you one', 'Awards aren’t everything', 'Biscuit?', 'I think you’re great', 'Next one’s yours', 'Come on, let’s get a drink', 'I never win at bingo, either'],
  /** Pinning up the award of {other}. Said by the player or a colleague, never by the winner. */
  pinUp: ['Up you go, {other}', 'A bit higher… there', 'Is it straight?', 'This spot’s for {other}', 'One more for the board', 'Where did the pins go?', 'Smile, {other}! Oh, it’s a photo', 'Now everybody can see it', 'Well earned, {other}', 'That looks good up there']
}

/* ---------- Pay ---------- */

/** Ways to ask for money. */
export type Manner = 'modest' | 'confident' | 'arrogant'

/** {n} is the pay they'd like, or the one that's offered. */
export const RAISE = {
  ask: {
    modest: ['Sorry, do you have a minute?', 'It’s about my pay… if that’s OK', 'Could I maybe earn {n}?', 'Only if there’s enough…', 'I don’t want to be a bother…', 'I wondered about a small raise', 'Would {n} be too much?', 'I made a little list…'],
    confident: ['I’d like to talk about my pay', 'I think {n} is fair', 'I’ve earned a raise', 'My work speaks for itself', 'Let’s talk about {n}', 'It’s time for a raise', 'I’m ready for the next step', 'Have a look at my record'],
    arrogant: ['You can’t afford to lose me', '{n}. And that’s me being nice', 'Stars cost money', 'I’m worth double, but… {n}', 'Pay me like the best. I am', 'Let’s skip to the yes', 'Who else would you give it to?', 'My mug alone deserves a raise']
  } satisfies Record<Manner, string[]>,
  /** How it's answered. */
  answer: {
    accept: ['Yes. You’ve earned it', '{n} it is', 'Done. Thank you for your work', 'Agreed', 'That’s fair. {n}', 'Yes, gladly', 'I was about to suggest it', 'Deal'],
    counter: ['How about {n}?', 'I can do {n}', 'Let’s meet at {n}', '{n}, and we talk again later', 'Not quite. {n}?', 'The safe says {n}', 'I’d go up to {n}', 'My offer is {n}'],
    refuse: ['Not right now, sorry', 'The safe can’t take it', 'Not this time', 'Let’s talk again later', 'I have to say no today', 'I can’t do that now', 'Sorry, it doesn’t fit', 'Ask me again another day']
  },
  accepted: ['Yes! Thank you!', 'Really? Great!', 'Noodles for everybody!', 'You won’t regret it', 'I’m framing this payslip', 'Best meeting ever', 'New mousepad, here I come', 'I’ll try not to skip back', 'I had a plan B. Not needed', 'Now I can afford the good tea'],
  /** They take less than they asked for. */
  counterYes: ['{n}? All right, deal', 'I can live with that', 'Fair enough', 'Meet you in the middle', 'Good. Shake on it', 'Better than nothing. Thanks', 'You drive a hard bargain', 'Deal, if I keep the chair'],
  counterNo: ['I was hoping for more', 'Then I’d rather wait', 'Hmm. No, thanks', 'My cat earns more', 'I’ll think about it', 'That’s a bit low', 'Let’s try again later', 'I know what I’m worth'],
  refused: ['Oh. Okay…', 'I see', 'Well, it was worth a try', 'Then it’s toast again', 'I’ll ask again', 'Can I at least have a plant?', 'Hmph', 'I understand…', 'So no new keyboard', 'You’ll miss me at lunch']
}

/** Talking about pay before somebody starts. {n} is an amount. */
export const HIRING = {
  ask: {
    modest: ['{n} would be lovely', 'Is {n} all right?', 'I’d start for {n}', 'I don’t need much. {n}?', 'I’m happy with {n}', 'Whatever’s fair. {n}?', 'I hoped for {n}, maybe', '{n}, and a desk by the window?'],
    confident: ['I’m looking for {n}', '{n}, and I can start now', 'My rate is {n}', '{n} is what I’m worth', 'I’d say {n}. You?', 'For {n} I’m all yours', 'I had {n} in mind', '{n}, and you won’t regret it'],
    arrogant: ['{n}. I don’t do discounts', 'Others offered me more. {n}?', '{n}, and my own mug', 'You’re lucky I’m free. {n}', '{n} for a genius is cheap', 'Make it {n} and I’ll smile', 'I start at {n}. I start high', '{n}. Take your time. Tick, tock']
  } satisfies Record<Manner, string[]>,
  accepted: ['Deal! Where do I sit?', 'When do I start?', 'I’ll get my box', 'You won’t regret it', 'Great! Is there coffee?', 'I’ve practised that handshake', 'I’m in!', 'Which desk is mine?'],
  counterYes: ['{n}? Fine, I’m in', 'All right. But I want a window', 'Deal, if there are snacks', 'You’re good at this. Deal', 'Okay, {n} it is', 'I like you. Yes', 'We’ll talk again. But yes', 'Close enough. Deal'],
  counterNo: ['Then no, thank you', 'Sorry, that’s too low', 'I’ll keep looking', 'That won’t cover my tea', 'Good luck with your search', 'Maybe another time', 'I can’t start for that', 'My box and I are leaving'],
  refused: ['Your loss!', 'Oh well. Nice office, though', 'Thanks for your time', 'Can I keep the pen?', 'You’ve got my number', 'I’ll find my own way out', 'Good luck, then', 'Maybe next time']
}

export const OVERTIME = {
  start: ['I’ll stay a bit longer', 'Go ahead, I’ll lock up', 'Just this one thing…', 'I’m on a roll', 'Home can wait', 'One more, then I’m off', 'I’ll finish this first', 'The late shift is mine'],
  during: ['It’s so quiet now', 'Is that the fridge?', 'Dinner is a biscuit', 'Who turned the lights off?', 'I can hear the lamp', 'The cat’s still here, too', 'My chair has gone to sleep', 'Did everybody leave?', 'My plant thinks it’s night', 'Late, but nearly there'],
  end: ['Finally. Home!', 'That’s it for today', 'My bed misses me', 'Good night, office', 'Tomorrow I’m sleeping in', 'Worth it. I think', 'Lights off. Bye, cat', 'Now, where did I park?']
}

/* ---------- The day ---------- */

export const DAY = {
  /** At the start of their hours. */
  arrive: ['Morning, everybody!', 'I’m here! Who has coffee?', 'On time. Write that down', 'Hello, desk', 'Did I miss anything?', 'New day, new bugs', 'The traffic was all mine', 'Is it warm in here?', 'Right, let’s go', 'I dreamt I was already here', 'Hi! Nobody took my chair?', 'Reporting for work'],
  /** They start in the evening, so no "morning". */
  arriveLate: ['Evening, everybody!', 'The night shift is here', 'Good, it’s finally dark', 'I’m wide awake', 'Is there any coffee left?', 'My favourite time of day', 'You go home, I’ve got this', 'Hello, moon'],
  /** Came in after their hours began. */
  late: ['Sorry! The road was a snail', 'My alarm has a bug', 'I’m not late. I’m buffering', 'Did anybody notice?', 'I was here in spirit', 'The cat was on my keys', 'Every light was red', 'Shh. I’ve always been here'],
  /** At the end of their hours. */
  leave: ['See you tomorrow!', 'That’s my time!', 'I’m off. Don’t touch my mug', 'Bye, everybody!', 'My sofa is calling', 'Out of office', 'Water my plant if I’m late', 'Off to do nothing', 'Have a good one!', 'Save me a seat', 'Time to go!', 'Don’t work too long'],
  /** Working hours, and no work. */
  bored: ['I’ve sorted my pens. Twice', 'Is the clock broken?', 'Any jobs? Anybody?', 'I counted the ceiling tiles', 'Spin… spin…', 'My mouse needs a walk', 'So… how’s everybody?', 'I named all the plants', 'I could reorganise the fridge', 'Is it lunch yet?', 'I’ve read the whole wall', 'I miss having a bug', 'My chair goes round 11 times', 'Hello, dust']
}

export const BREAK = {
  eat: ['I’m getting a snack', 'My stomach has a deadline', 'Lunch! Who’s coming?', 'What’s in the fridge?', 'I can’t think on empty', 'Just a small sandwich', 'I smell food', 'Back in one biscuit', 'Food first, then ideas', 'I was promised cake'],
  drink: ['I need a drink', 'Coffee run!', 'My mug is empty again', 'Does anybody want anything?', 'Time for a refill', 'Water. I should drink water', 'The kettle’s calling', 'Dry as an old manual', 'One cup, then back', 'Hydrate or crash'],
  /** To {other}. */
  invite: ['Coming for a bite, {other}?', 'Coffee, {other}?', 'Shall we take a break?', 'Join me in the kitchen?', 'I’ll buy you a water', 'Lunch? I’m not eating alone', 'Want to split a sandwich?', 'Come on, five minutes']
}

/** Asking {other} for a game, and what they say to it. */
export const PLAY = {
  pool: ['Pool, {other}?', 'Rack them up?', 'Fancy a game of pool?', 'Loser tidies the kitchen?', 'I’ve been practising my break', 'Best of three at the table?', 'I’ll even let you start', 'The cue is calling, {other}'],
  pingpong: ['Ping-pong, {other}?', 'Ping?', 'First to eleven?', 'I’ve got the good bat', 'Want to lose at ping-pong?', 'Quick match?', 'The table’s free!', 'My serve is dangerous today'],
  foosball: ['Table football, {other}?', 'Two against… well, one?', 'No spinning the rods!', 'First to ten?', 'I’ll take the red ones', 'The keeper’s warmed up', 'Fancy a match, {other}?', 'Loser oils the rods'],
  airhockey: ['Air hockey, {other}?', 'First to seven?', 'Fancy a match, {other}?', 'I’ll take the left goal', 'Mind your fingers!'],
  yes: ['You’re on!', 'Pong!', 'Finally, a challenge', 'Prepare to lose', 'One game. Or five', 'I’ll get my lucky bat', 'Sure!', 'I thought you’d never ask'],
  no: ['Maybe later', 'I’m still sore from last time', 'Not now, sorry', 'I’d only win again', 'After this, okay?', 'My wrist says no', 'Ask me in an hour', 'I retired undefeated'],
  won: ['Yes! Champion!', 'Too easy', 'Did everybody see that?', 'Rematch? I have time', 'Pure skill. And some luck', 'I’d like to thank the table', 'Good game!', 'And that’s how it’s done'],
  lost: ['The table’s crooked', 'The sun was in my eyes', 'Best of three?', 'I wasn’t ready', 'Good game, {other}', 'I let you win', 'That one touched the net!', 'Next time…']
}

/* ---------- Life in the office (0.5.0) ---------- */

export const MESS = {
  spill: ['Oops!', 'Oh no. My drink!', 'Whoops', 'That was full, too', 'The floor was thirsty', 'And it was a good one', 'Nobody move'],
  miss: ['So close', 'Almost in', 'The bin moved', 'Two points. For effort'],
  /** The one who made it cleans it up, or doesn't. */
  mine: ['I’ll wipe that up', 'My mess, my cloth', 'Good as new in a second', 'Where’s the cloth?'],
  not: ['Nobody saw that', 'It’ll dry', 'That was there before', 'Somebody will get it', 'It’s modern art', 'Not today'],
  /** Somebody else's: a neat person who passes, or whoever is around after a long while. */
  yours: ['I can’t walk past that', 'Who left this here?', 'It takes a second, people', 'There. Much better'],
  fine: ['Fine, I’ll do it', 'Is that still here?', 'All right, all right'],
  thanks: ['Thanks, {name}!', 'You’re a star, {name}', 'What would we do without you?', 'Oh, that was me. Sorry!']
}
export const JANITOR = {
  hello: ['Morning! What have we got?', 'Hello, floor', 'Here I am. Mind the bucket', 'Let’s see what they did'],
  evening: ['Evening! Nice and quiet', 'My favourite time of day', 'Now it’s just me and the mop'],
  bye: ['All clean. See you!', 'That’s me done', 'Keep it like this!', 'Bye! Mind the wet floor'],
  spill: ['Mind the wet floor', 'Coffee again', 'I’ve got it, don’t worry', 'One swipe and it’s gone'],
  cup: ['This one has legs', 'Another cup', 'Off to the dishes'],
  crumbs: ['Somebody had a biscuit', 'I found your crumbs', 'Swish, swish'],
  tea: ['Five minutes. I’ve earned it', 'Ahh. Tea', 'You can see yourself in that floor']
}
export const SPARE = {
  shorts: ['Just one more', 'A cat on a robot!', 'How do they fold that?', 'Ha!', 'I could dance like that'],
  stream: ['Jump. Jump!', 'The chat’s asleep', 'Left! Your left!', 'She’s been at it for hours', 'No spoilers, please'],
  video: ['So that’s how it’s made', 'Part one of nine', 'He restored a toaster', 'I learned something', 'Who builds this in a day?'],
  /** Joining a call, and what comes after one in five of them. */
  join: ['Hello? Can you hear me?', 'I’m in!', 'Who’s here?', 'You’re on mute'],
  game: ['Ping-pong instead?', 'Enough talk. A match?', 'Meet you at the table'],
  drink: ['Coffee? In person?', 'Shall we get a drink?', 'We’re in the same room, you know'],
  channels: ['Kitchen table', 'Lo-fi corner', 'Lunch?']
}
export const DAYS = {
  birthday: ['Happy birthday, {name}!', 'Hip, hip…', '…hooray!', 'Make a wish, {name}!'],
  born: ['For me? You remembered!', 'I’m getting emotional', 'Who told you?'],
  blown: ['All of them in one go!', 'I can’t say what I wished for', 'Who wants a slice?'],
  proud: ['That was a big one!', 'Look who’s done!', 'I heard. Well done, {other}!', 'What a job, {other}!'],
  humble: ['My keyboard needs a rest', 'Thanks! I need a snack', 'It put up a fight', 'Up here!'],
  post: ['Post!', 'Parcel for you!', 'It says “this way up”'],
  parcel: ['My parcel!', 'It’s here!', 'So much paper, such a small thing', 'I’ll keep the box']
}

/* ---------- Work ---------- */

export const BOARD = {
  /** Takes a job from the board: {job}. */
  take: ['This one’s mine', 'I’ll take {job}', 'Ooh, {job}', 'I can do that one', 'Dibs!', 'Right up my street', 'Let’s see… this one', 'Got one! Back to my desk', 'That one has my name on it', 'I’ll have a go at this'],
  /** Nothing on it. */
  empty: ['Nothing for me?', 'All done? Wow', 'An empty board. Suspicious', 'I’ll check again later', 'Not a single note', 'So… coffee?', 'I could dust it', 'Clean as a new repo'],
  /** Puts the card of a finished job into the drawer: {job}. */
  drawer: ['In the drawer you go', 'Filed. Done. Lovely', 'One less on the board', 'Into the drawer: {job}', 'Goodbye, {job}', 'That drawer’s filling up', 'A whole drawer of done', 'Rest well, little card', 'Done means drawer', 'This one’s for the archive'],
  /** Turns the board over, to the awards or back to the jobs. */
  turn: ['And… flip!', 'Let’s see the other side', 'Mind your fingers', 'Over it goes', 'It squeaks every time', 'Other side, please', 'Hold on, I’m turning it', 'This never gets old']
}

/** Bringing a note to a colleague's desk. */
export const NOTE = {
  /** It's about {job}. */
  job: ['It’s about {job}', 'A note on {job}', 'For you: {job}', 'Have a look: {job}', 'Something about {job}', 'This goes with {job}', 'I wrote it down: {job}', 'Here, my notes on {job}'],
  /** It's about {file}. */
  file: ['It’s about {file}', 'Have a look at {file}', 'I left a note on {file}', 'A word about {file}', 'This is for {file}', 'About your {file}', 'Notes on {file}', '{file}. It’s all in here'],
  /** They aren't at their desk. */
  away: ['I’ll leave it here', 'Not in? On the keyboard, then', 'They’ll find it', 'Next to the mug. Perfect', 'I’ll put it on top', 'Don’t blow away, note', 'Right in the middle', 'There. Can’t miss it'],
  thanks: ['Thanks, {name}!', 'Ah, that helps', 'Just what I needed', 'Thanks! I’ll read it now', 'On paper? How fancy', 'You’re a star', 'Good to know, thanks', 'Lovely handwriting', 'Put it on the pile. Thanks!', 'Oh! Good thing you told me']
}

/* ---------- Things to own ---------- */

export const BUY = {
  car: ['I bought a car!', 'New wheels!', 'It still smells new', 'My savings have four wheels now', 'I only went in to look', 'It was love at first beep', 'Goodbye, old rust bucket', 'Look what’s parked outside', 'It has a cup holder!', 'I’m taking the long way home'],
  desk: ['New thing for my desk!', 'I’ve wanted this for ages', 'My desk is coming together', 'Unboxing time!', 'It fits perfectly', 'Payday well spent', 'Now it feels like mine', 'I deserve this', 'Don’t touch. It’s new', 'Look how it shines'],
  /** They have a super car now, and everybody should know. */
  superCar: ['Did you hear that engine?', 'Oh, that? That’s mine', 'Nought to lunch in 3 seconds', 'Please don’t breathe on it', 'It’s parked in the sun for you', 'I drove round the block twice', 'Listen to it purr!', 'It has no room for shopping', 'You can look. From there', 'I’ll take the noisy way home', 'Yes, it’s fast. Thanks', 'Did I drop my keys? Oh, these?'],
  admireCar: ['Whoa! Whose is that?', 'Can I have a ride, {other}?', 'That’s yours, {other}?', 'It’s louder than the printer', 'I’m in the wrong job', 'May I sit in it? Just once?', 'My car is hiding now', 'That colour!', 'What does it run on? Wages?', 'I can hear it in my mug', 'Beautiful. Where do bags go?', 'Take a picture of me with it!'],
  admireDesk: ['Ooh, is that new?', 'Nice one, {other}!', 'Where did you get that?', 'I want one, too', 'Your desk is getting fancy', 'Good taste, {other}', 'That suits you', 'Can I try it?']
}

/** Claude has bought something for Claude's own desk, or a car. Each line fits both. */
export const CLAUDE_BUYS = ['I bought myself something', 'I treated myself', 'Yes, it’s mine. All mine', 'I read every review first', 'Managers need nice things, too', 'I thought about it for 2 seconds', 'Tasteful, don’t you think?', 'I chose the colour myself', 'Does it suit me?', 'No more window shopping', 'I’ll take good care of it', 'I made a list of pros. No cons']

/** Presents from the player. Nothing here says what's inside, or that it's Christmas. */
export const GIFT = {
  /** The player, to {other}. */
  give: ['This is for you, {other}', 'I got you something', 'Here. Don’t shake it', 'A little something for you', 'I saw it and thought of you', 'Open it, {other}!', 'I wrapped it myself. Sorry', 'Surprise!', 'Guess what’s inside', 'It’s not a bug, I promise'],
  /** Unwrapping it. */
  open: ['For me? Really?', 'What could it be…', 'Can I shake it first?', 'So much tape…', 'I’ll save the paper', 'Is it a pony?', 'This ribbon has a password', 'Wait, I want to guess', 'Nearly there…', 'I’m no good at waiting'],
  /** It fits them. */
  love: ['It’s just what I wanted!', 'How did you know?', 'I love it!', 'I’m never giving this back', 'You really know me', 'Best present ever!', 'Wow. I’m speechless', 'I’ve wanted one for years', 'It’s perfect. Thank you!', 'I’m showing everybody'],
  /** It doesn't quite fit them. Still kind. */
  okay: ['Oh! That’s… nice', 'Thank you. How thoughtful', 'Somebody chose this with care', 'I’ll find a place for it', 'Ooh, that’s new to me', 'Thanks! Lovely paper, too', 'That’s kind of you', 'I’m sure I’ll enjoy it', 'Well, that’s a surprise', 'You shouldn’t have. Really'],
  /** Some time later, whether it fitted or not. */
  after: ['Look what I got!', 'I kept the ribbon', 'What do I give back?', 'I’ve told my mum about it', 'That was a nice surprise', 'I should write a thank-you card', 'I found more tape on my sleeve', 'I do like presents', 'Somebody thought of me', 'The box is nice, too']
}

/** Lock screens. */
export const LOCK = {
  /** They've just picked a new one. */
  made: ['New lock screen. Fancy, hm?', 'It took me ages to choose', 'Even my clock looks good', 'That’s so me', 'I’ll leave just to see it', 'Better than the old one', 'Don’t guess my password', 'Look, but don’t log in', 'Pretty and secure', 'Now I need a break to use it'],
  /** On the screen, under the clock, in one line. For short breaks, not for when they've gone home. */
  status: ['Back in 5', 'Getting coffee', 'Back soon', 'Be right back', 'Stretching my legs', 'Not at my desk', 'Locked. Nice try', 'Out for a bit', 'Gone thinking', 'Taking a break', 'Please don’t touch', 'Ask the rubber duck']
}

/* ---------- Visitors ---------- */

/**
 * Heave & Niece, who come to rearrange the office: a contractor and his niece. Either of them can say any line,
 * but `uncle` is only for him and `niece` only for her. `team` is for whoever is moved.
 */
export const CONTRACTOR = {
  arrive: ['Hello! We’re here to rearrange', 'Did somebody order a new layout?', 'Right, where do we start?', 'We’ve brought our tape measure', 'Nice place! Let’s shuffle it', 'Don’t mind us. Carry on', 'Your furniture called us', 'Heave and Niece. We’re both here'],
  /** Looking round and measuring. */
  look: ['Hm. That could go there', 'Measure twice, move once', 'I can see it already', 'A bit to the left…', 'This corner has potential', 'Two steps… yes, that fits', 'Let’s give that some air', 'Where did I put my pencil?'],
  /** Carrying things. */
  move: ['Mind your toes!', 'Lift with the knees…', 'Coming through!', 'Heavier than it looks', 'And… hup!', 'Easy… easy…', 'What’s in here? Bricks?', 'One more push', 'Not a scratch. I looked', 'Round the corner we go'],
  /** To each other, while they work. */
  uncle: ['Your end or my end?', 'That’s my niece. Strong as two', 'In my day we had no trolley', 'She does the thinking', 'You push, I’ll point', 'Forty years, still two thumbs', 'Mind the corner, dear', 'She reads the plan. I lift'],
  niece: ['Uncle, the plan’s upside down', 'Bend your knees, Uncle', 'That’s a rug. Not a hat', 'One day it’s “Niece & Heave”', 'I’ll do the maths, you heave', 'Uncle, that’s not our trolley', 'I measured it. Trust me', 'He gives every sofa a name'],
  done: ['There. Much better', 'And no screws left over!', 'Everything’s in its place', 'Have a walk round', 'I’d work here', 'Straight as a ruler', 'What do you think?', 'Same room, new office'],
  leave: ['That’s us done. Bye!', 'Call us if it moves by itself', 'Enjoy the new view', 'Right, off to the next one', 'Thanks for having us!', 'We’ll see ourselves out', 'Keep the pencil. We have ten', 'Be nice to that floor'],
  /** Somebody whose desk is being moved. */
  team: ['Hey, I was sitting there!', 'Careful with my mug!', 'Do I move, too?', 'Will I get a window?', 'My crumbs had a system', 'Where’s my desk going?', 'Ooh, new neighbours', 'Goodbye, old corner', 'Don’t mix up my cables', 'Can I ride along on it?']
}

/**
 * The words of the auto decorate window. Not spoken, so they may be longer than a bubble. {n} is an amount of the studio's money.
 * They match arrange() and undoArrange() in the main process.
 */
export const DECORATE = {
  title: 'Auto decorate',
  button: 'Auto decorate…',
  about: 'Makes rooms out of your office: places to eat, read, play and sit together, with light and plants. You see it first, and nothing moves until you agree.',
  budget: {
    label: 'New things',
    /** A budget of 0. */
    none: 'None, only move things',
    upTo: 'Up to {n}',
    hint: 'The most it may cost. It never buys desks or machines people work with, and never sells anything.'
  },
  style: {
    label: 'Style',
    any: 'What suits the studio'
  },
  recipe: { label: 'Kind of room', any: 'Surprise me', about: 'Another mix each time, in a style that suits the studio' },
  keep: 'Leave everything I have where it is',
  garden: 'Also the garden',
  gardenHint: 'It only adds things there.',
  papers: 'Also wallpaper and floor',
  /** From 0 to 100. */
  score: 'This room gets {n} of 100 for looks.',
  scoreNow: 'Now it has {n}.',
  few: { inside: '{n} new things', garden: '{n} of them in the garden' },
  looking: 'Looking for a layout…',
  another: 'Another one',
  /** What the layout on show costs. */
  cost: 'The new décor costs {n}.',
  free: 'This layout costs nothing.',
  accept: 'Use this layout',
  acceptFor: 'Use this layout for {n}',
  cancel: 'Leave it as it is',
  /** The plan is the office as it is, with nothing new. */
  same: 'This room is already good: nothing better was found. Try another kind of room, another style or a larger budget.',
  /** Agreed. By then it's done and paid for; the movers only act it out. */
  coming: 'Agreed. Heave & Niece are on their way.',
  /** While they work, nothing is bought or moved by hand. */
  wait: { title: 'Heave & Niece are still at work', text: 'You can place things when they’re done' },
  undo: {
    button: 'Undo auto decorate…',
    ask: 'Put everything back to where it was?',
    /** {n} is what the new décor cost that's still there (OfficeState.arranged.cost). */
    refund: 'The new décor goes back to the shop, and you get {n} back.',
    /** That's 0. */
    free: 'There’s no new décor to give back, so you get no tokens back.',
    /** Always true, so always next to it. */
    rest: 'What you’ve moved since then goes back, too. What you’ve sold stays sold. What you’ve bought since then stays where it is.',
    limit: 'You can undo it until you auto decorate again or move to a bigger building.',
    yes: 'Put it back',
    no: 'Keep it like this',
    /** {n} is what undoArrange() gives back. */
    done: 'Everything is back where it was. You got {n} back.',
    doneFree: 'Everything is back where it was.'
  },
  /** For what the window sees before it asks. An error from the main process has more in it: show that as it is. */
  refused: {
    /** Something was bought, sold, moved, turned or assigned since the preview, or the studio moved. */
    changed: 'The office has changed since this preview. Look for a new layout.',
    poor: 'The new décor costs {n}. {why} Choose a smaller budget.',
    /** {name} is something bought after it, that stands where something has to go back to. */
    blocked: 'Something you bought later is in the way: {name}. Move it first, then undo.',
    nothing: 'There’s nothing to undo.'
  },
  /** For drawKey: the signs in the preview. What's moved and turned has the sign for `moved`; `turned` is only for the same spot. */
  key: { old: 'Old place', moved: 'Moved', turned: 'Turned', new: 'New' }
}

/** Trick-or-treaters at the door. */
export const TREAT = {
  child: ['Trick or treat!', 'Boo! Is anybody there?', 'Guess what I am!', 'Do you have any sweets?', 'Is this office haunted?', 'My bag still has room', 'I’m very scary. Mum said so', 'Treat, please. Or trick!', 'Do robots live here?', 'We’re real monsters. Honest'],
  /** Whoever hands out the sweets, just before they do. There are two or three children. */
  player: ['Aah! Monsters!', 'Happy Halloween!', 'Take two. One’s for the road', 'Treat! Definitely treat', 'You scared me. Well done', 'Here you go. Sweets!', 'Help yourselves', 'Don’t eat them all at once', 'Great costumes!', 'Please don’t haunt the printer'],
  /** The children, with their sweets. */
  thanks: ['Thank you!', 'Thanks! Happy Halloween!', 'This is the best door!', 'Bye! Boo!', 'One for me, one for my ghost', 'You’re nice for a grown-up', 'Can we come back tomorrow?', 'My bag’s getting heavy!', 'Wow, sweets!', 'We won’t haunt you. Promise']
}

/* ---------- Outside ---------- */

/**
 * The firms from outside.ts, while they work and when they've finished. Two come from each, and either of
 * them can say any line. The grass has grown for `mowing`, and there's snow on the ground for `roads`.
 */
export const FIRM = {
  mowing: {
    work: ['Straight lines, happy lawn', 'Who hid a sock in here?', 'Mind the daisies!', 'What? I can’t hear you!', 'It’s like a haircut, but bigger', 'Up… and down… and up', 'This grass has ambitions', 'My father taught me this. Twice', 'Watch your feet, please!', 'I dream in stripes'],
    done: ['Look at those stripes!', 'Short back and sides', 'Please don’t walk on it. Yet', 'It’ll grow back. It always does', 'Smell that? Fresh grass', 'Tuft and Daughter, at your lawn', 'Not one blade out of line', 'We missed a bit. On purpose']
  },
  trees: {
    work: ['Timber! Well, twigs', 'Hold the ladder, please', 'Just a little off the top', 'Hello up here!', 'Is this branch important?', 'I’ve got leaves in my ears', 'Watch out below!', 'My uncle’s good at pointing', 'A bird’s watching me work', 'Snip. Snip. Oops'],
    done: ['Now you can see the sky', 'That’s one tidy tree', 'It feels lighter already', 'Twig and Nephew. We branch out', 'Nobody fell. Good day', 'It wanted a fringe. I said no', 'All the twigs are in the van', 'See you when it’s bushy again']
  },
  roads: {
    work: ['Make way for the plough!', 'Snow? What snow?', 'Mind the heap!', 'Left a bit… there’s the road', 'I found a car park under here', 'One road down, the town to go', 'Shovel, breathe, shovel', 'Cold hands, warm engine', 'Please don’t build it back', 'I think that was a hedge'],
    done: ['There. You can walk again', 'Road’s clear!', 'Town Works. And so do we', 'Take small steps, all the same', 'Best heap in town, that one', 'If it snows again, so do we', 'Now for something hot', 'Your car’s in there somewhere']
  },
  bins: {
    work: ['Binjamin! Bins, please!', 'One person’s rubbish…', 'So many noodle boxes', 'Heave… and in it goes', 'Who throws away a good chair?', 'Paper here, the rest there', 'Don’t mind the beeping', 'This one’s heavy. Old plans?', 'I’ve smelled worse', 'Stand clear of the back'],
    done: ['All empty. Fill them up!', 'See you next time!', 'Clean as a whistle. Nearly', 'Bye, bins', 'On to the next street', 'That was a good one', 'Lids down, please', 'We take everything but advice']
  }
}

/** People who walk past the office. Each key but `any` is for a kind of walker, or for weather that's really there. */
export const PASSER = {
  any: ['What do they do in there?', 'Is that a robot at the desk?', 'I only came out for bread', 'Nice office. Big windows', 'Which way was the bus stop?', 'I’d like to work there', 'Did I lock the door?', 'I’m not lost. I’m exploring', 'They always look so busy', 'Somebody waved at me!', 'Now, what did I come out for?', 'Ten thousand steps. Nearly'],
  /** With a dog, to it or about it. */
  dog: ['Not that lamp post again', 'Who’s walking whom?', 'Drop it. Whatever it is', 'He says hello to everybody', 'No, we’ve sniffed that one', 'Come on, just one more corner', 'That’s a car, not a cat', 'Such a good dog. Mostly', 'We go where the nose goes', 'Leave that poor bush alone', 'Yes, that’s an office. Come on', 'Home’s the other way, silly'],
  /** Pushing a pram. */
  pram: ['Shh. Finally asleep', 'Look, an office! Say “office”', 'Round the block once more', 'Please don’t honk', 'We’ve lost a tiny sock', 'Who dropped the giraffe again?', 'I’ve forgotten what sleep is', 'No, you can’t work there yet'],
  /** Running, or on a bicycle. */
  fast: ['On your left!', 'Can’t stop! Personal best!', 'Is it uphill both ways?', 'Nearly home. I say that a lot', 'Why do I do this?', 'Make way! Sorry!', 'Just one more street', 'My watch says I’m proud'],
  /** Only while it rains. */
  rain: ['Lovely weather. For ducks', 'My umbrella’s on strike', 'Who ordered this?', 'My socks are swimming', 'It’s only water', 'I knew I’d need this umbrella', 'Around that puddle… or not', 'It looks so dry in there'],
  /** Only with snow on the ground. */
  snow: ['Crunch, crunch, crunch', 'Careful, it’s slippery', 'I can’t feel my nose', 'Is there a path under here?', 'So quiet, with all this snow', 'Who wants a snowball?', 'My boots have a leak', 'I’m walking like a penguin']
}

/** Employees about what goes on outside. */
export const OUTSIDE = {
  /** Looking out of the window. Each key but `any` needs the thing to be there to see; the first four are the keys of FIRM. */
  window: {
    mowing: ['I could watch that all day', 'Now I want to mow something', 'Look at those neat rows', 'So that’s the noise', 'If only my code were that tidy', 'They missed a bit. No, got it', 'Goodbye, jungle', 'Can they do my hair, too?'],
    trees: ['That ladder makes me nervous', 'Don’t look down. I’m looking', 'More light for my desk!', 'I should prune my inbox, too', 'Oh no, I liked that branch', 'Now that’s a branch cleanup', 'How do they get back down?', 'The tree looks surprised'],
    roads: ['Here comes the plough!', 'That heap’s taller than me', 'It’s like a very big eraser', 'So we can go home after all', 'Somebody has a warm job', 'I want to drive that', 'Bye, snow. It was nice', 'Look at it go!'],
    bins: ['Is it bin day already?', 'There go my old drafts', 'Did I throw away my lunch?', 'That truck’s hungry', 'Beep, beep, beep… I know', 'Real garbage collection', 'Goodbye, noodle boxes', 'I hope my mug isn’t in there'],
    any: ['I’m only resting my eyes', 'Outside looks so detailed', 'Fresh air. In theory', 'Just checking it’s still there', 'I do my best thinking here', 'So that’s where the sky went', 'It’s a nice view. For a wall', 'I’m watching the car park grow', 'Who left the world on?', 'One more minute'],
    dog: ['Dog! Everybody, a dog!', 'Look at those ears!', 'Can we get an office dog?', 'The cat has seen it, too', 'I need to say hello to it', 'That tail is having a good day', 'Best thing I’ve seen all day', 'It looked at me!'],
    walker: ['Where are they all going?', 'I think they saw me. Wave!', 'Nice coat', 'They’ve got the right idea', 'Another fan of our office', 'I should go for a walk, too', 'Do they know we can see them?', 'That one walks like my boss'],
    bird: ['Hello, bird', 'It’s looking for a bug. Same', 'Do you have wings to spare?', 'That one sings off-key', 'It built a nest. I built a list', 'Shh. Don’t tell the cat', 'So small, and so loud', 'I’d like to fly to lunch, too'],
    squirrel: ['A squirrel! No, it’s gone', 'It’s hiding something', 'I also forget where I put things', 'That’s one fast squirrel', 'It has more savings than me', 'Up the tree. Down the tree', 'Nuts. Literally', 'It never uses the stairs'],
    /** Only while it rains. */
    rain: ['Good day to be indoors', 'I left my window open. At home', 'Listen to it on the roof', 'My umbrella’s at home. Dry', 'The lawn’s having a drink', 'Rain makes me want soup', 'Which drop wins? The left one', 'I’m staying until it stops'],
    /** Only with snow on the ground. */
    snow: ['Everything’s so white', 'I want to jump in that', 'Who’s first in the snow?', 'I can see somebody’s footprints', 'The car park has disappeared', 'It looks like an empty page', 'One snowball. Just one', 'I’m glad the heating works']
  },
  /** Meeting them, on the way in or out. */
  meet: {
    /** Somebody walking by. */
    walker: ['Hello!', 'Out for a walk?', 'You first', 'Yes, I work in there', 'No, the robot’s friendly', 'Bus stop? Down the road', 'Enjoy your walk!', 'Hi! Sorry, after you'],
    dog: ['Hello, you! Yes, you!', 'May I pat your dog?', 'Who’s a good dog?', 'What’s your name, fluffy?', 'I don’t have any treats. Sorry!', 'That nose is cold!', 'You’ve made my day', 'Can you stay? Do you code?'],
    /** One of the firms, any of them. */
    firm: ['Thank you! That looks great', 'Do you need a coffee?', 'I’ll walk round, don’t worry', 'That’s hard work. Thanks!', 'It’s never looked better', 'Is that thing hard to drive?', 'Shall I hold something?', 'You’re making us look good']
  },
  /** What they answer: a walker, somebody with a dog, or one of the firms. */
  answer: {
    walker: ['Hello! Nice office', 'Hello there!', 'You look like you need some air', 'Thanks. You, too!', 'Is it fun in there?', 'So you’re the one who waves', 'Can’t stop. My bus!', 'Oh! People do come out'],
    dog: ['Go on, he loves that', 'Careful, he licks', 'Now he’ll want to work here', 'He likes you!', 'Say hello! …He’s shy', 'He only wants your sandwich', 'You’ve got a friend now', 'That’s his happy tail'],
    firm: ['All part of the job', 'No trouble at all', 'Coffee? You’re my hero', 'Tell your boss!', 'Mind the machine, please', 'You type, we tidy', 'Somebody has to do it', 'Nice of you to say so']
  }
}

/* ---------- Seasons ---------- */

/** `chat` is for any time in the season, also before and after the day itself. `admire` is for when they stand in front of a decoration: at Christmas that's always the tree. */
export const SEASON = {
  christmas: {
    chat: ['Is anybody up for carols?', 'I’ve had biscuits for lunch', 'There’s still tape on my thumb', 'Who ate the gingerbread roof?', 'I asked for socks. I mean it', 'One more song about bells…', 'Are you on the nice list?', 'I’m wishing for zero bugs', 'My scarf is still half a scarf', 'Is there any cocoa?', 'Sprouts are a tradition. Sadly', 'Happy holidays, everybody!'],
    admire: ['What a lovely tree', 'Is the tree straight? Nearly', 'It smells of pine in here', 'The cat has plans for that tree', 'So many lights!', 'I could look at it all day', 'It’s so cosy in here', 'Who carried that tree in?', 'Can the tree stay until March?', 'The star’s my favourite part']
  },
  halloween: {
    chat: ['I’m dressed as a tired person', 'Are there any sweets left?', 'Did the lights just flicker?', 'Boo! …Sorry', 'My inbox is the scary part', 'What was that? Oh, my chair', 'I watched a scary film. Alone', 'Ghosts don’t scare me. Much', 'What rhymes with pumpkin?', 'Something moved in my code', 'Was that the cat? Say yes', 'Halloween suits this office'],
    admire: ['Ooh, spooky', 'I’d better not touch it', 'Somebody had fun with this', 'Is that thing looking at me?', 'Creepy. Can we keep it?', 'I’m not walking past that alone', 'Lovely and gruesome', 'I like it best in the dark']
  },
  easter: {
    chat: ['I found an egg in my drawer', 'Is chocolate a breakfast?', 'Has anybody seen a rabbit?', 'I hid an egg. I forgot where', 'Ears first or tail first?', 'Spring! My plant noticed, too', 'I painted an egg. It’s abstract', 'How do rabbits carry eggs?', 'My desk is full of foil', 'Lunch is egg-shaped today', 'I hide better than I find', 'I do like Easter'],
    admire: ['So many colours!', 'It looks like spring in here', 'Did the rabbit do all this?', 'That’s cheerful', 'Cute! Who made that?', 'Can you eat the decorations?', 'Pastel suits this office', 'Now I want chocolate']
  }
}

/* ---------- Marketing and Support ---------- */

/**
 * Small talk about posts, comments and issues, never about what one of them says. `sent` is only for when
 * something really went out, `good` and `bad` for how people took it. Nobody makes fun of those who write in.
 */
export const MARKETING = {
  idle: ['What’s our story today?', 'Is that a good headline?', 'I count characters in my sleep', 'I have a title. No text yet', 'Let’s not say “excited”', 'What’s new? Really new?', 'A picture would say it better', 'No exclamation marks today', 'Titles are the hard part', 'I like a good first line'],
  work: ['What did we really build?', 'Shorter. Shorter…', 'Is that true? I’ll check', 'Is that out yet? No? Then cut', 'First the facts, then the fun', 'No made-up numbers', 'One idea per post', 'Which picture shows it best?', 'Would I read this?', 'Every place has its own tone'],
  sent: ['It’s out!', 'Posted. Deep breath', 'Off it goes', 'I’ll try not to refresh', 'Our post is live!', 'Be nice to it, internet', 'Read it twice, posted it once', 'Out in the world now', 'No typos. I think', 'Now for some tea'],
  good: ['People like it!', 'That went down well', 'What kind comments', 'They like what we built', 'The team should see this', 'That made my day', 'So plain words do work', 'I’ll remember that headline', 'A good day for our post', 'I’m refreshing with joy'],
  bad: ['Hm. That’s a quiet post', 'That one didn’t land', 'My headline was too clever', 'I’ll learn from this one', 'Next time, less text', 'They have a point', 'Perhaps the wrong day', 'Well, I liked it', 'Fair criticism. Noted', 'The next one will be clearer']
}

export const SUPPORT = {
  idle: ['No new questions right now', 'Does anybody need help?', 'I like a good bug report', 'Every question is a good one', 'I’m all ears', 'Kettle on, inbox open', 'People notice the small things', 'I save the nicest comments', 'Quiet today. Everybody all right?', 'Somebody’s first issue is special'],
  work: ['Let’s see what they wrote', 'Good question', 'Does it happen here, too?', 'Step one, step two…', 'I’ll check before I answer', 'Thanks for telling us', 'What would help them most?', 'Is that in the docs?', 'Has anybody else seen this?', 'Let’s find out together'],
  sent: ['Answered!', 'I hope that helps', 'Reply sent', 'Short, kind and true', 'One answer, on its way', 'Right. Who’s next?', 'Nobody should wait too long', 'I read it aloud first', 'Write back any time', 'There. One more answered'],
  good: ['They said thank you!', 'Aww, what a nice message', 'That’s why I do this', 'That goes on my wall', 'What a lovely comment', 'Glad we could help', 'Kind words. I’ll pass them on', 'They made my day', 'The team will love this', 'I’m smiling at my screen'],
  bad: ['I’d be annoyed, too', 'That’s not how it should be', 'I’m sorry they had that', 'They’re right to tell us', 'Ouch. But good to know', 'Let’s make that right', 'That must be frustrating', 'I’m glad they wrote to us', 'Not a good day for them', 'We can do better']
}

/* ---------- The player's character ---------- */

/** What the player's character mutters at their own chores. */
export const YOU = {
  papers: ['Who printed all this?', 'This goes there. That goes… hm', 'Page 3 of 2?', 'Paper beats rock. And me', 'I found the floor!', 'Filed under F, for finished', 'Look, a clean corner', 'That’s one pile less', 'Ouch. Paper cut', 'So this is what a desk is'],
  crimp: ['Orange-white, orange…', 'Green-white, blue…', 'Blue-white, green…', 'Brown goes last', 'Click. Lovely', 'Eight tiny wires, two thumbs', 'Where did the plug roll to?', 'That one’s a bit short', 'Strip, sort, trim, crimp', 'Now test it. Please be green'],
  network: ['Is it plugged in?', 'Off. Ten seconds. On again', 'Blink for me…', 'Green light! Good light!', 'Which port was it?', 'I should label these', 'The router gets the best spot', 'The switch does the sharing', 'This one goes to the kitchen?', 'Cables in, chaos out', 'Password on a sticky note? No', 'Hello, internet']
}

/* ---------- Messages to the manager ---------- */

/**
 * Chat messages to Claude. These are about real work: each says only what the event says, nothing about
 * what comes next or how good it is. Send one only when the event really happened. Keep {job} under 45
 * characters and {file} to the file's name. Leave out lines with a gap there's no value for (`gapsOf`).
 */
export const CHAT = {
  /** The job {job} started. */
  started: ['Started: {job}', 'I’ve started on “{job}”.', 'Got the job, thanks. Starting now: {job}', 'At my desk and working on “{job}”.', 'Picked this one up: {job}', '“{job}” is with me. I’ve started.', 'Starting work on “{job}”.', 'Hi Claude, I’m on it: {job}'],
  /** One big edit to {file}: {n} lines added and removed. */
  bigChange: ['Big change in {file}. Lines changed: {n}', 'I’ve just changed a lot in {file}. Lines: {n}', 'That was a big one: {file}, lines changed: {n}', 'Heads-up: large edit in {file}. Lines changed: {n}', 'Just so you know, that was a big edit to {file}. Lines changed: {n}', 'Large change made to {file}, as part of “{job}”.', 'A big edit just went into {file}. Lines changed: {n}', 'For the record: {file}, lines changed: {n}'],
  /** A test run ended well. */
  testsPass: ['The tests I just ran pass.', 'Test run finished: passed. This is for “{job}”.', 'Green! The tests I ran for “{job}” pass.', 'Just ran the tests. They pass.', 'Tests run, tests passed. Job: {job}', 'The test run came back green.', 'Update on “{job}”: the tests I ran pass.', 'Good news from the test run: it passed.'],
  /** A test run ended badly. */
  testsFail: ['The tests I just ran don’t pass.', 'Test run finished: failed. This is for “{job}”.', 'Red. The test run for “{job}” failed.', 'Just ran the tests, and there are failures.', 'Update on “{job}”: the test run failed.', 'The test run came back red.', 'Tests run, and not all is well. Job: {job}', 'Not so good: the test run failed.'],
  /** A single step went wrong while the job goes on. */
  error: ['Something went wrong in a step of “{job}”.', 'I got an error while working on “{job}”.', 'One of my steps just failed. Job: {job}', 'That didn’t work: I got an error. I’m still on “{job}”.', 'Ran into an error on “{job}”.', 'Hm, an error. This is about “{job}”.', 'A step failed just now. The job is still open: {job}', 'Small update on “{job}”: the last step gave an error.'],
  /** {n} steps in a row went wrong. */
  stuck: ['I’m stuck on “{job}”. Errors in a row: {n}', 'This one’s fighting back: {job}. Errors in a row: {n}', 'Not getting anywhere with “{job}” right now. Errors in a row: {n}', '“{job}” keeps giving me errors. In a row so far: {n}', 'Honest update: I’m stuck. Job: {job}', 'The same wall again. Errors in a row on “{job}”: {n}', 'I keep running into errors on “{job}”.', 'Stuck for the moment. Errors in a row: {n}'],
  /** A command has been running for {n} minutes. */
  waiting: ['Waiting for a command to finish. So far: {n} min', 'My command is still running, {n} min now.', 'Still waiting for a command. Job: {job}', 'A command for “{job}” has been running for {n} min.', 'I’m not idle, I’m waiting: a command has been running for {n} min.', 'Nothing new yet. My command is still running ({n} min).', '“{job}” is waiting for a command to finish.', 'Slow command. It’s been {n} min, and it’s still going.'],
  /** The job {job} ended normally. */
  finished: ['Finished: {job}', 'I’m done with “{job}”.', '“{job}” is finished.', 'That’s it from me on “{job}”.', 'Job finished: {job}', 'I’ve come to the end of “{job}”.', 'Handed in: {job}', 'Hi Claude, “{job}” is finished on my side.'],
  /** The job {job} ended with an error. */
  failed: ['“{job}” didn’t work out. It ended with an error.', 'Bad news: {job} failed.', 'I couldn’t finish “{job}”.', 'The job ended with an error: {job}', 'Sorry, “{job}” failed.', '“{job}” is not finished. It stopped with an error.', 'This one went wrong: {job}', 'Failed: {job}'],
  /** Somebody stopped the job {job}. */
  stopped: ['Stopped: {job}', 'I’ve stopped work on “{job}”.', '“{job}” was stopped before it was finished.', 'Okay, hands off the keyboard. Stopped: {job}', 'Stopped before the end: {job}', '“{job}” ended early. It was stopped.', 'Got it, I’m stopping. Job: {job}', 'Work on “{job}” has been stopped.'],
  /** Would like to earn {n}. */
  raise: ['Hi Claude, do you have a minute? I’d like to talk about my pay.', 'Could we talk about a raise? I was thinking of {n}.', 'I’d like to ask for a raise, to {n}. When would suit you?', 'Quick question, not about work: how about {n} for me?', 'I’ve been thinking about my pay. Would {n} be possible?', 'May I come over to your desk? It’s about a raise.', 'Dear Claude, I practised this in the mirror: I’d like a raise.', 'Is this a good time to ask for {n}? If not, when is?']
}

/** Claude sends the player to their computer, where a question or a request from {name} waits. */
export const POINT = {
  /** {name} asks something about their job. */
  worker: ['{name} has a question for you', 'Your computer. It’s {name}', 'Could you answer {name}?', '{name} is waiting for you', 'It’s on your screen. From {name}', '{name} needs an answer', 'There’s a question from {name}', '{name} asked you something'],
  /** Claude itself asks. */
  own: ['I have a question for you', 'It’s on your computer', 'Could you check your screen?', 'I need your answer on this one', 'Your computer has a question', 'I can’t decide this one for you', 'Quick question, over there', 'Your desk, when you can'],
  /** {name} needs a permission. */
  workerAllow: ['{name} needs your okay', '{name} is waiting for a yes or no', 'Is it okay what {name} wants to do?', '{name} has a request for you', 'It’s on your computer. From {name}'],
  /** Claude itself needs one. */
  ownAllow: ['I need your okay for something', 'May I? It’s on your computer', 'I can’t do this without your yes', 'There’s a request on your screen', 'Could you allow something for me?']
}
