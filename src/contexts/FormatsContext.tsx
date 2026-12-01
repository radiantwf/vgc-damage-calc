import React, {
  createContext,
  useContext,
  ReactNode,
  useState,
  useEffect,
  useCallback,
} from "react";
import { ShowdownFormats } from "../models/showndown.model";
import { ShowdownDataService } from "../services/showdown.utils/showdown.data.service";
import { usagesService } from "../services/usages.service";
import { regulationStatsReuse } from "../config/regulationStatsReuse";

const defaultGen = 9;
const defaultGame = "Champions";
ShowdownDataService.setCurrentGameEnv(defaultGame, defaultGen);

interface ReusedStats {
  reg: string;
  month: string;
}

export interface FormatsState {
  showdownFormats: ShowdownFormats | undefined;
  currentGen: number;
  currentGame: string | undefined;
  currentReg: string | undefined;
  currentMonthTag: string | undefined;
  currentRule: string | undefined;
  currentCutline: string | undefined;
  reusedStats: ReusedStats | undefined;
  checkingStatsReuse: boolean;
  loading: boolean;
  error: string | undefined;
}

export interface FormatsActions {
  setCurrentGame: (game: string | undefined) => void;
  setCurrentReg: (reg: string | undefined) => void;
  setCurrentMonthTag: (monthTag: string | undefined) => void;
  setCurrentRule: (rule: string | undefined) => void;
  setCurrentCutline: (cutline: string | undefined) => void;
  refreshData: () => Promise<void>;
}

export interface UseFormatsDataReturn extends FormatsState, FormatsActions {
  calcGen: 0 | 9;
  statsReg: string | undefined;
  gameList: string[];
  regList: string[];
  monthTagList: string[];
  ruleList: string[];
  cutlineList: string[];
}

const getGameList = (formats?: ShowdownFormats): string[] => {
  if (!formats) {
    return [];
  }
  return Array.from(new Set(formats.games));
};

const getRegListByGame = (
  formats?: ShowdownFormats,
  game?: string
): string[] => {
  if (!formats || !game) {
    return [];
  }
  const regs = formats.gameRegs.get(game) || [];
  const priorityRegs = Object.keys(regulationStatsReuse).filter(
    (reg) =>
      formats.getGame(reg) === game &&
      (regs.includes(reg) || getReuseCandidate(formats, reg)),
  );
  return [...priorityRegs, ...regs.filter((reg) => !priorityRegs.includes(reg))];
};

const getGameByReg = (
  formats?: ShowdownFormats,
  reg?: string
): string | undefined => {
  if (!formats || !reg) {
    return undefined;
  }

  return formats.getGame(reg);
};

const getGenByGame = (
  formats?: ShowdownFormats,
  game?: string
): number => {
  return formats?.getGen(game) || defaultGen;
};

function getReuseCandidate(
  formats?: ShowdownFormats,
  reg?: string,
): ReusedStats | undefined {
  if (!formats || !reg) return undefined;
  const sourceReg = regulationStatsReuse[reg];
  const game = formats.getGame(reg);
  if (!sourceReg || sourceReg === reg || !game || formats.getGame(sourceReg) !== game) {
    return undefined;
  }
  const month = formats.getYyyyMMList(sourceReg)?.[0];
  return month ? { reg: sourceReg, month } : undefined;
}

function getStatsOptions(state: FormatsState) {
  const { showdownFormats, currentReg, reusedStats } = state;
  return {
    monthTagList: reusedStats
      ? [reusedStats.month]
      : showdownFormats?.getYyyyMMList(currentReg) || [],
    ruleList: showdownFormats?.getRuleList(reusedStats?.reg ?? currentReg) || [],
    cutlineList: showdownFormats?.cutlineList || [],
  };
}

function selectStats(state: FormatsState): FormatsState {
  const { monthTagList, ruleList, cutlineList } = getStatsOptions(state);
  const keepOrFirst = (list: string[], value?: string) =>
    value && list.includes(value) ? value : list[0];
  return {
    ...state,
    currentMonthTag: keepOrFirst(monthTagList, state.currentMonthTag),
    currentRule: keepOrFirst(ruleList, state.currentRule),
    currentCutline: keepOrFirst(cutlineList, state.currentCutline),
  };
}

function selectRegStats(state: FormatsState): FormatsState {
  const { showdownFormats, currentReg } = state;
  const candidate = getReuseCandidate(showdownFormats, currentReg);
  const hasIndexedMonths = Boolean(showdownFormats?.getYyyyMMList(currentReg)?.length);
  return selectStats({
    ...state,
    reusedStats: hasIndexedMonths ? undefined : candidate,
    checkingStatsReuse: Boolean(hasIndexedMonths && candidate),
  });
}

const useFormatsData = (): UseFormatsDataReturn => {
  const [state, setState] = useState<FormatsState>({
    showdownFormats: undefined,
    currentGen: defaultGen,
    currentGame: defaultGame,
    currentReg: undefined,
    currentMonthTag: undefined,
    currentRule: undefined,
    currentCutline: undefined,
    reusedStats: undefined,
    checkingStatsReuse: false,
    loading: false,
    error: undefined,
  });

  const gameList = getGameList(state.showdownFormats);
  const regList = getRegListByGame(state.showdownFormats, state.currentGame);
  const { monthTagList, ruleList, cutlineList } = getStatsOptions(state);

  const { showdownFormats, currentReg, checkingStatsReuse } = state;
  useEffect(() => {
    if (!checkingStatsReuse || !showdownFormats || !currentReg) return;
    const months = showdownFormats.getYyyyMMList(currentReg) || [];
    const rules = showdownFormats.getRuleList(currentReg) || [];
    let cancelled = false;

    const check = async () => {
      const hasNativeStats = await usagesService.hasShowdownStats(
        currentReg,
        months,
        rules,
        showdownFormats.cutlineList,
      );
      if (cancelled) return;
      setState((prev) => {
        if (prev.currentReg !== currentReg || prev.showdownFormats !== showdownFormats) {
          return prev;
        }
        return selectStats({
          ...prev,
          checkingStatsReuse: false,
          reusedStats:
            hasNativeStats === false
              ? getReuseCandidate(showdownFormats, currentReg)
              : undefined,
        });
      });
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [checkingStatsReuse, currentReg, showdownFormats]);

  const setCurrentReg = useCallback(
    (reg: string | undefined) => {
      setState((prev) => {
        if (reg === prev.currentReg || !prev.showdownFormats) return prev;
        const currentGame = reg
          ? getGameByReg(prev.showdownFormats, reg)
          : prev.currentGame;
        if (reg && !getRegListByGame(prev.showdownFormats, currentGame).includes(reg)) return prev;
        const currentGen = getGenByGame(prev.showdownFormats, currentGame);
        ShowdownDataService.setCurrentGameEnv(currentGame, currentGen, reg);
        return selectRegStats({
          ...prev,
          currentGame,
          currentReg: reg,
          currentGen,
        });
      });
    },
    []
  );

  const setCurrentGame = useCallback(
    (game: string | undefined) => {
      if (game === state.currentGame) return;
      if (!state.showdownFormats) return;
      if (game && !getGameList(state.showdownFormats).includes(game)) return;

      const nextReg = getRegListByGame(state.showdownFormats, game)[0];
      ShowdownDataService.setCurrentGameEnv(
        game,
        getGenByGame(state.showdownFormats, game),
        nextReg,
      );

      setState((prev) => ({
        ...prev,
        currentGame: game,
      }));
      setCurrentReg(nextReg);
    },
    [setCurrentReg, state.currentGame, state.showdownFormats]
  );

  const setCurrentMonthTag = useCallback(
    (monthTag: string | undefined) => {
      setState((prev) => {
        if (!prev.showdownFormats || monthTag === prev.currentMonthTag) return prev;
        if (monthTag && !getStatsOptions(prev).monthTagList.includes(monthTag)) return prev;
        return { ...prev, currentMonthTag: monthTag };
      });
    },
    []
  );

  const setCurrentRule = useCallback(
    (rule: string | undefined) => {
      setState((prev) => {
        if (!prev.showdownFormats || rule === prev.currentRule) return prev;
        if (rule && !getStatsOptions(prev).ruleList.includes(rule)) return prev;
        return { ...prev, currentRule: rule };
      });
    },
    []
  );

  const setCurrentCutline = useCallback(
    (cutline: string | undefined) => {
      if (cutline === state.currentCutline) return;
      if (!state.showdownFormats) return;

      const availableCutlines = state.showdownFormats.cutlineList || [];
      if (cutline && !availableCutlines.includes(cutline)) return;

      setState((prev) => ({ ...prev, currentCutline: cutline }));
    },
    [state.currentCutline, state.showdownFormats]
  );

  const refreshData = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: undefined }));

    try {
      const formats = await usagesService.getFormats();
      setState((prev) => {
        const newState = {
          ...prev,
          showdownFormats: formats || undefined,
          loading: false,
          error: undefined,
        };

        if (formats) {
          const availableGames = getGameList(formats);
          const currentGame =
            prev.currentGame && availableGames.includes(prev.currentGame)
              ? prev.currentGame
              : getGameByReg(formats, prev.currentReg) ||
                (availableGames.includes(defaultGame)
                  ? defaultGame
                  : availableGames[0]);
          const availableRegs = getRegListByGame(formats, currentGame);
          const currentReg =
            prev.currentReg && availableRegs.includes(prev.currentReg)
              ? prev.currentReg
              : availableRegs[0];
          const currentGen = getGenByGame(formats, currentGame);
          ShowdownDataService.setCurrentGameEnv(
            currentGame,
            currentGen,
            currentReg,
          );
          return selectRegStats({ ...newState, currentGame, currentReg, currentGen });
        }

        return newState;
      });
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : "加载数据失败",
      }));
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  return {
    ...state,
    calcGen: state.currentGame === "Champions" ? 0 : 9,
    statsReg: checkingStatsReuse ? undefined : state.reusedStats?.reg ?? currentReg,
    gameList,
    regList,
    monthTagList,
    ruleList,
    cutlineList,
    setCurrentGame,
    setCurrentReg,
    setCurrentMonthTag,
    setCurrentRule,
    setCurrentCutline,
    refreshData,
  };
};

interface FormatsContextType extends UseFormatsDataReturn {}
const FormatsContext = createContext<FormatsContextType | undefined>(undefined);

export const FormatsProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const value = useFormatsData();
  return (
    <FormatsContext.Provider value={value}>{children}</FormatsContext.Provider>
  );
};

export const useFormats = (): FormatsContextType => {
  const context = useContext(FormatsContext);
  if (context === undefined) {
    throw new Error("useFormats must be used within a FormatsProvider");
  }
  return context;
};
