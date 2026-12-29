// What changed in each version, as this edition has it.
import text from '../../../CHANGELOG.md?raw'
import { changesSince, listedChanges, type ChangelogVersion } from '../../shared/changelog'
import { LITE } from '../../shared/edition'

export const allChanges = (): ChangelogVersion[] => listedChanges(text, LITE)
export const newChanges = (from: string, to: string): ChangelogVersion[] => changesSince(text, LITE, from, to)
