import { Competition } from '../../prisma/generated/client';
import type { MatchId } from '@psg/shared/ids';
import type { SeasonYear } from '@psg/shared/time';
import { FormattedMatch } from '../../shared/types/formatted-match.type';
import { Match } from './types/match.type';

export type LoadMatchesResult = {
    unknownCompetitions: string[];
};

export abstract class IMatchesDbService {
    abstract getMatches(
        dates: { from: Date; to?: Date },
        withResult?: boolean,
    ): Promise<Match[]>;
    abstract getOneMatch(id: MatchId, withResult?: boolean): Promise<Match | null>;
    abstract getHomeMatchesForSeason(seasonStartYear: SeasonYear): Promise<Match[]>;

    abstract loadMatches(matches: FormattedMatch[]): Promise<LoadMatchesResult>;
    abstract createMatch(payload: {
        date: string;
        atHome: boolean;
        opponent: string;
        competition: Competition;
        result?: {
            isWin: boolean;
            score: string;
        };
    }): Promise<void>;
}
