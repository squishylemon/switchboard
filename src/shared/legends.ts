// Legendary applicants. They turn up rarely when hiring.
// The bios of historical people are facts; their lines are the game's own banter, not quotes.
import type { LookSpec, RoleId, Trait } from './office'

export interface Legend {
  id: string
  /** Up to 16 characters. */
  name: string
  role: RoleId
  title: string
  bio: string
  traits: Trait[]
  look: LookSpec
  /** For the sticky note on their monitor. */
  motto: string
  /** What they say when they come in. */
  hello: string
  /** What they say around the office. */
  lines: string[]
}

export const LEGENDS: Legend[] = [
  {
    id: 'james-podesta', name: 'James Podesta', role: 'programmer', title: 'The legendary programmer',
    bio: 'The rarest applicant in the pile. Bugs hand in their notice when he parks outside, and the coffee machine starts warming up by itself.',
    traits: ['coffee', 'retro', 'joker'],
    look: { hair: 0, style: 'short', skin: 0, outfit: 'hoodie', top: 8, pants: 0, hat: 'none', hatColor: 0, glasses: true, beard: true },
    motto: 'Compiles first try', hello: 'I heard you have bugs?',
    lines: ['I don’t debug. I negotiate', 'That bug and I go way back', 'Semicolons fear me', 'I read the stack trace for fun', 'One more commit, then lunch', 'It was a one-line fix', 'My rubber duck asks me things', 'Works on every machine']
  },
  {
    id: 'ada-lovelace', name: 'Ada Lovelace', role: 'programmer', title: 'The Countess of Lovelace',
    bio: 'In 1843 she published notes on Charles Babbage’s Analytical Engine. They include what’s often called the first computer program.',
    traits: ['books', 'music', 'tea'],
    look: { hair: 4, style: 'bun', skin: 4, outfit: 'dress', top: 4, pants: 1, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'See note G', hello: 'You built the machine? Finally!',
    lines: ['I left a note. It’s a long one', 'My first program had no computer', 'Could it write music, too?', 'Mr Babbage would want two', 'Punch cards never crash', 'My notes outgrew the article', 'Loops are rather lovely']
  },
  {
    id: 'grace-hopper', name: 'Grace Hopper', role: 'programmer', title: 'The compiler pioneer',
    bio: 'She wrote one of the first compilers in 1952, and her work shaped COBOL. She retired from the US Navy as a rear admiral.',
    traits: ['coffee', 'social', 'neat'],
    look: { hair: 5, style: 'short', skin: 0, outfit: 'blazer', top: 8, pants: 4, hat: 'cap', hatColor: 4, glasses: true, beard: false },
    motto: 'Waste no time', hello: 'Reporting for duty!',
    lines: ['Let the compiler do that', 'Check the relay for moths', 'Who wasted that nanosecond?', 'Code should read like English', 'At ease, everybody', 'We’ve always done it this way?', 'All hands on deck!']
  },
  {
    id: 'otl-aicher', name: 'Otl Aicher', role: 'ui', title: 'The pictogram maker',
    bio: 'He led the design team of the 1972 Munich Olympics, with pictograms meant to be clear in any language. He also co-founded the Ulm School of Design.',
    traits: ['minimal', 'neat', 'quiet'],
    look: { hair: 5, style: 'short', skin: 0, outfit: 'tee', top: 7, pants: 4, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Stay on the grid', hello: 'Where is your grid?',
    lines: ['Does it work without words?', 'Forty-five degrees. Perfect', 'That icon has too many lines', 'I drew a sign for the kitchen', 'Take one more thing away', 'The grid forgives nothing', 'Even the cat is aligned today']
  },
  {
    id: 'baroness-bezel', name: 'Baroness Bezel', role: 'ui', title: 'The lady of the rounded corner',
    bio: 'Nobody knows where her barony is. It has excellent margins, and every door in it says whether you push or pull.',
    traits: ['collector', 'tea', 'plants'],
    look: { hair: 6, style: 'bob', skin: 1, outfit: 'dress', top: 9, pants: 1, hat: 'beret', hatColor: 4, glasses: true, beard: false },
    motto: 'Round the corners', hello: 'Darling, your margins!',
    lines: ['One pixel to the left, darling', 'That shadow is far too heavy', 'A modal? In this house?', 'I curtsy only to good contrast', 'My door says pull. It pulls', 'Never centre in anger', 'Who chose this grey?']
  },
  {
    id: 'hokusai', name: 'Hokusai', role: 'artist2d', title: 'The master of the wave',
    bio: 'The Japanese artist behind The Great Wave, a print from around 1831, when he was about 70. He used more than thirty names in his life.',
    traits: ['plants', 'tea', 'messy'],
    look: { hair: 5, style: 'bun', skin: 3, outfit: 'overalls', top: 5, pants: 0, hat: 'none', hatColor: 0, glasses: false, beard: true },
    motto: 'One more wave', hello: 'You have a wall? Good',
    lines: ['Needs more blue', 'I changed my name again', 'Thirty-six views of the fridge', 'I’m only getting started', 'The mountain can be small', 'Hold still, cat. I’m drawing', 'Waves are hard. Practise']
  },
  {
    id: 'michelangelo', name: 'Michelangelo', role: 'artist3d', title: 'The sculptor of David',
    bio: 'He finished David in 1504, from a block of marble that two sculptors before him had given up on. He also painted the ceiling of the Sistine Chapel.',
    traits: ['night', 'messy', 'quiet'],
    look: { hair: 4, style: 'curly', skin: 3, outfit: 'overalls', top: 7, pants: 3, hat: 'none', hatColor: 0, glasses: false, beard: true },
    motto: 'It’s in the block', hello: 'Show me your worst marble',
    lines: ['There’s no undo in marble', 'Low poly? How low?', 'I could do your ceiling, too', 'Dust? That’s progress', 'My neck still hurts', 'Turn it. Now look again', 'He’s in there. I can tell']
  },
  {
    id: 'lizzie-magie', name: 'Lizzie Magie', role: 'gamedesigner', title: 'The board game inventor',
    bio: 'She patented The Landlord’s Game in 1904. It was a protest against land monopolies, and Monopoly grew out of it.',
    traits: ['gamer', 'books', 'social'],
    look: { hair: 0, style: 'bun', skin: 4, outfit: 'blazer', top: 1, pants: 3, hat: 'straw', hatColor: 0, glasses: false, beard: false },
    motto: 'Who gets the rent?', hello: 'Let’s play. You’re the tenant',
    lines: ['Games can make a point', 'Who owns the kitchen?', 'I have two sets of rules', 'You landed on my chair', 'The rent here is too high', 'Read the rules. Then argue', 'I patented mine']
  },
  {
    id: 'gunpei-yokoi', name: 'Gunpei Yokoi', role: 'gamedesigner', title: 'The pocket game pioneer',
    bio: 'At Nintendo he came up with the Game & Watch handhelds and designed the cross-shaped control pad. He helped develop the Game Boy, too.',
    traits: ['gamer', 'retro', 'minimal'],
    look: { hair: 2, style: 'short', skin: 3, outfit: 'blazer', top: 8, pants: 4, hat: 'none', hatColor: 0, glasses: true, beard: false },
    motto: 'Old parts, new play', hello: 'Is this seat near a socket?',
    lines: ['Does it need colour?', 'Four shades are plenty', 'Will the batteries last?', 'Cheap parts, good ideas', 'It has to fit in a pocket', 'I’d play that on a train', 'Fun first, chips later']
  },
  {
    id: 'mary-shelley', name: 'Mary Shelley', role: 'writer', title: 'The mother of Frankenstein',
    bio: 'She began Frankenstein at 18, after a challenge among friends to write a ghost story. It came out in 1818.',
    traits: ['night', 'books', 'tea'],
    look: { hair: 0, style: 'long', skin: 4, outfit: 'dress', top: 8, pants: 1, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'It’s alive!', hello: 'What a lovely, dark office',
    lines: ['The monster never got a name', 'I do my best work in storms', 'Every draft is stitched up', 'Be kind to what you build', 'Give the monster a line', 'Perfect weather for chapter two', 'Who’s for a ghost story?']
  },
  {
    id: 'delia-derbyshire', name: 'Delia Derbyshire', role: 'sound', title: 'The electronic music pioneer',
    bio: 'At the BBC Radiophonic Workshop in 1963, she and Dick Mills turned Ron Grainer’s score into the Doctor Who theme, spliced together on tape.',
    traits: ['music', 'retro', 'night'],
    look: { hair: 3, style: 'bob', skin: 4, outfit: 'stripes', top: 3, pants: 4, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Cut, splice, repeat', hello: 'What does this lamp sound like?',
    lines: ['That loop needs a longer room', 'Pass me the razor blade', 'The fridge hums in B flat', 'I played the lampshade today', 'Slow it down. Lower. There', 'No synths. Just tape and time', 'Hear that? Lovely, isn’t it']
  },
  {
    id: 'katherine-johnson', name: 'K. Johnson', role: 'tester', title: 'The checker of orbits',
    bio: 'Katherine Johnson was a mathematician at NASA. In 1962 she checked the computer’s numbers for John Glenn’s flight around the Earth.',
    traits: ['neat', 'music', 'books'],
    look: { hair: 2, style: 'curly', skin: 1, outfit: 'blazer', top: 5, pants: 4, hat: 'none', hatColor: 0, glasses: true, beard: false },
    motto: 'Check the numbers', hello: 'Shall I check that for you?',
    lines: ['The computer agrees with me', 'Show me the working', 'I count the stairs, too', 'It’s right. I checked twice', 'Why? How? Why not?', 'Start from where it lands', 'Decimals matter out there']
  },
  {
    id: 'nana-null', name: 'Nana Null', role: 'tester', title: 'The gentle destroyer',
    bio: 'She only wanted to look at your form. She typed her knitting pattern into the phone number field, and now three servers are down.',
    traits: ['cats', 'tea', 'foodie'],
    look: { hair: 5, style: 'bun', skin: 0, outfit: 'stripes', top: 6, pants: 1, hat: 'none', hatColor: 0, glasses: true, beard: false },
    motto: 'Is it meant to smoke?', hello: 'Is this the any key, dear?',
    lines: ['I only pressed it twice, dear', 'It said don’t, so I did', 'Minus one biscuit, please', 'I named my cat undefined', 'I pasted my whole recipe in', 'It’s broken again. Well done me', 'Do you want it back?']
  },
  {
    id: 'marie-curie', name: 'Marie Curie', role: 'researcher', title: 'The double Nobel winner',
    bio: 'She won the Nobel Prize in Physics in 1903 and in Chemistry in 1911. With Pierre Curie she discovered polonium and radium.',
    traits: ['quiet', 'books', 'sporty'],
    look: { hair: 0, style: 'bun', skin: 4, outfit: 'dress', top: 8, pants: 4, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Measure it again', hello: 'Where do I put my samples?',
    lines: ['Don’t touch my notebooks', 'It glows? Interesting', 'A tonne of ore, a pinch of data', 'Second prize? I have two firsts', 'I’ll cycle home, thanks', 'One result is a rumour', 'Your lab has a coffee machine?']
  },
  {
    id: 'tommy-flowers', name: 'Tommy Flowers', role: 'devops', title: 'The builder of Colossus',
    bio: 'A Post Office engineer who led the team that built Colossus, an electronic machine that helped break German codes at Bletchley Park.',
    traits: ['retro', 'neat', 'tea'],
    look: { hair: 2, style: 'short', skin: 0, outfit: 'overalls', top: 5, pants: 4, hat: 'none', hatColor: 0, glasses: true, beard: false },
    motto: 'Never switch it off', hello: 'Where’s the machine room?',
    lines: ['Leave it on. Valves like that', 'It needs more valves', 'They said it wouldn’t work', 'I can’t say what I built', 'Uptime is a state of mind', 'Smells like warm electronics', 'I brought my own soldering iron']
  },
  {
    id: 'john-snow', name: 'John Snow', role: 'data', title: 'The doctor with the map',
    bio: 'When cholera hit Soho in 1854, he traced the outbreak to one water pump. His map of the deaths came out the year after.',
    traits: ['quiet', 'neat', 'sporty'],
    look: { hair: 4, style: 'short', skin: 0, outfit: 'blazer', top: 8, pants: 4, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Put it on a map', hello: 'Who tests the water here?',
    lines: ['I know something, actually', 'Plot it. Then point at it', 'I’ll skip the water cooler', 'Take the handle off', 'That cluster isn’t chance', 'Every dot is somebody', 'Winter? No, wrong Snow']
  },
  {
    id: 'alan-turing', name: 'Alan Turing', role: 'security', title: 'The codebreaker',
    bio: 'In 1936 he described a machine that can compute anything computable. In the war he helped break Enigma at Bletchley Park.',
    traits: ['sporty', 'quiet', 'messy'],
    look: { hair: 2, style: 'short', skin: 0, outfit: 'blazer', top: 3, pants: 4, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Will it ever halt?', hello: 'I ran here. Is there a puzzle?',
    lines: ['Are you a machine? Just asking', 'Weak keys make short nights', 'My mug is chained up', 'It halts. Probably', 'I need a longer tape', 'I’ll race the bus home', 'That password took a minute']
  },
  {
    id: 'hedy-lamarr', name: 'Hedy Lamarr', role: 'security', title: 'The star with a patent',
    bio: 'A Hollywood film star. In 1942 she and the composer George Antheil patented radio control that hops between frequencies, so it’s hard to jam.',
    traits: ['night', 'music', 'collector'],
    look: { hair: 2, style: 'long', skin: 4, outfit: 'dress', top: 0, pants: 1, hat: 'none', hatColor: 0, glasses: false, beard: false },
    motto: 'Keep hopping', hello: 'Yes, that one. Where’s my desk?',
    lines: ['Never stay on one channel', 'I invent between takes', 'Jam this', 'No autographs. Only patents', 'A piano roll gave us the idea', 'Is this my good side?', 'Your Wi-Fi password is awful']
  }
]
