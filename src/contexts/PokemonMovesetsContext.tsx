import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
  useRef,
  useEffect,
  useMemo,
} from "react";
import { UsagesService } from "../services/usages.service";
import {
  ChaosNatureSpread1,
  ChaosSpread2,
  MetaBuildsUsage,
  MovesetsUsage,
  MovesetType,
} from "../models/showndown.model";
import { SpeciesData } from "../vendors/smogon/pokemon-showdown/sim/dex-species";
import { useFormats } from "./FormatsContext";
import { usePokemonUsage } from "./PokemonUsageContext";
import { computeStat } from "../utils/stats.utils";
import { championsActualEvToDisplayEv } from "../utils/champions.stats";

interface PokemonMovesetsContextType {
  disableAutoSelect: boolean;
  setDisableAutoSelect: (disable: boolean | AutoSelectDisableOptions) => void;

  itemsUsageList: MovesetsUsage[] | undefined;
  itemsUsageListUpdated: boolean;
  setItemsUsageListUpdated: (updated: boolean) => void;

  movesUsageList: MovesetsUsage[] | undefined;
  movesUsageListUpdated: boolean;
  setMovesUsageListUpdated: (updated: boolean) => void;

  teratypesUsageList: MovesetsUsage[] | undefined;
  teratypesUsageListUpdated: boolean;
  setTeratypesUsageListUpdated: (updated: boolean) => void;

  abilitiesUsageList: MovesetsUsage[] | undefined;
  abilitiesUsageListUpdated: boolean;
  setAbilitiesUsageListUpdated: (updated: boolean) => void;

  chaosSpread1: ChaosNatureSpread1[] | undefined;
  metaBuildsUsageList: MetaBuildsUsage[] | undefined;
  metaBuildsUsageListUpdated: boolean;
  setMetaBuildsUsageListUpdated: (updated: boolean) => void;

  chaosSpread2: Map<StatID, Map<number, number>> | undefined;

  loading: boolean;
  error: string | null;
}

export interface AutoSelectDisableOptions {
  items?: boolean;
  moves?: boolean;
  teratypes?: boolean;
  abilities?: boolean;
  metaBuilds?: boolean;
}

// 创建攻击者和防御者的独立上下文
const AttackerMovesetsContext = createContext<
  PokemonMovesetsContextType | undefined
>(undefined);
const DefenderMovesetsContext = createContext<
  PokemonMovesetsContextType | undefined
>(undefined);

// 通用的Movesets逻辑Hook（与 PokemonStateContext 使用相同的侧标识）
const usePokemonMovesetsLogic = (pokemonId?: string) => {
  const getAllAutoSelectDisabledOptions =
    useCallback((): AutoSelectDisableOptions => {
      return {
        items: true,
        moves: true,
        teratypes: true,
        abilities: true,
        metaBuilds: true,
      };
    }, []);
  const normalizeAutoSelectDisableOptions = useCallback(
    (
      disable: boolean | AutoSelectDisableOptions
    ): AutoSelectDisableOptions => {
      if (disable === true) {
        return getAllAutoSelectDisabledOptions();
      }
      if (disable === false) {
        return {};
      }
      return disable;
    },
    [getAllAutoSelectDisabledOptions]
  );
  const hasDisabledAutoSelectOptions = useCallback(
    (options: AutoSelectDisableOptions): boolean => {
      return Object.values(options).some((value) => value === true);
    },
    []
  );
  const shouldUseCurrentSpeciesForMovesets = useCallback(
    (speciesName?: string): boolean => {
      if (!speciesName) {
        return false;
      }
      return /-Mega(?:-[XYZ])?$/i.test(speciesName);
    },
    []
  );
  const {
    pokemonUsageParamsKey,
    loading: pokemonUsageLoading,
  } = usePokemonUsage();
  const [disableAutoSelect, setDisableAutoSelectState] = useState(false);
  const disableAutoSelectRef = useRef(false);
  const disableAutoSelectOptionsRef = useRef<AutoSelectDisableOptions>({});
  const autoSelectSuppressionGenerationRef = useRef(0);

  const [itemsUsageList, setItemsUsageList] = useState<
    MovesetsUsage[] | undefined
  >(undefined);
  const [itemsUsageListUpdated, setItemsUsageListUpdated] = useState(false);

  const [movesUsageList, setMovesUsageList] = useState<
    MovesetsUsage[] | undefined
  >(undefined);
  const [movesUsageListUpdated, setMovesUsageListUpdated] = useState(false);

  const [teratypesUsageList, setTeratypesUsageList] = useState<
    MovesetsUsage[] | undefined
  >(undefined);
  const [teratypesUsageListUpdated, setTeratypesUsageListUpdated] =
    useState(false);

  const [abilitiesUsageList, setAbilitiesUsageList] = useState<
    MovesetsUsage[] | undefined
  >(undefined);
  const [abilitiesUsageListUpdated, setAbilitiesUsageListUpdated] =
    useState(false);

  const [metaBuildsUsageList, setMetaBuildsUsageList] = useState<
    MetaBuildsUsage[] | undefined
  >(undefined);
  const [metaBuildsUsageListUpdated, setMetaBuildsUsageListUpdated] =
    useState(false);

  const [chaosSpread1, setChaosSpread1] = useState<
    ChaosNatureSpread1[] | undefined
  >(undefined);
  const [chaosSpread2Data, setChaosSpread2Data] = useState<
    ChaosSpread2[] | undefined
  >(undefined);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastMovesetsParamsRef = useRef<string>("");
  const { currentReg, statsReg, currentRule, currentMonthTag, currentCutline, checkingStatsReuse, calcGen } =
    useFormats();
  const [rootFormeSpecies, setRootFormeSpecies] = useState<
    { value: SpeciesData } | undefined
  >(undefined);
  const [species, setSpecies] = useState<{ value: SpeciesData } | undefined>(
    undefined
  );

  const setDisableAutoSelect = useCallback(
    (disable: boolean | AutoSelectDisableOptions) => {
      const options = normalizeAutoSelectDisableOptions(disable);
      const hasDisabledOptions = hasDisabledAutoSelectOptions(options);
      disableAutoSelectOptionsRef.current = hasDisabledOptions ? options : {};
      disableAutoSelectRef.current = hasDisabledOptions;
      if (hasDisabledOptions) {
        autoSelectSuppressionGenerationRef.current += 1;
      }
      setDisableAutoSelectState(hasDisabledOptions);
    },
    [hasDisabledAutoSelectOptions, normalizeAutoSelectDisableOptions]
  );

  useEffect(() => {
    const handler = (ev: Event) => {
      const e = ev as CustomEvent<{
        side: string;
        species?: { value: SpeciesData };
        root?: { value: SpeciesData };
      }>;
      const detail = e.detail as unknown as {
        side: string;
        species?: { value: SpeciesData };
        root?: { value: SpeciesData };
      };
      if (!detail) return;
      const isAtk =
        pokemonId === "pokemon-attacker" && detail.side === "pokemon-attacker";
      const isDef =
        pokemonId === "pokemon-defender" && detail.side === "pokemon-defender";
      const isAny = pokemonId === undefined;
      if (isAtk || isDef || isAny) {
        setRootFormeSpecies(detail.root);
        setSpecies(detail.species);
      }
    };
    window.addEventListener("pokemonSpeciesChanged", handler as EventListener);
    return () => {
      window.removeEventListener(
        "pokemonSpeciesChanged",
        handler as EventListener
      );
    };
  }, [pokemonId]);

  const setEmptyMovesets = useCallback(() => {
    setItemsUsageList([]);
    setMovesUsageList([]);
    setTeratypesUsageList([]);
    setAbilitiesUsageList([]);
    setMetaBuildsUsageList([]);
    setChaosSpread1([]);
    setChaosSpread2Data([]);
  }, []);

  const resetUsageListUpdatedFlags = useCallback(() => {
    setItemsUsageListUpdated(false);
    setMovesUsageListUpdated(false);
    setTeratypesUsageListUpdated(false);
    setAbilitiesUsageListUpdated(false);
    setMetaBuildsUsageListUpdated(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (checkingStatsReuse) {
      lastMovesetsParamsRef.current = "";
      setEmptyMovesets();
      resetUsageListUpdatedFlags();
      setLoading(false);
      return;
    }
    if (!rootFormeSpecies) {
      if (disableAutoSelectRef.current) {
        disableAutoSelectRef.current = false;
        disableAutoSelectOptionsRef.current = {};
        setDisableAutoSelect(false);
        resetUsageListUpdatedFlags();
      }
      lastMovesetsParamsRef.current = "";
      setEmptyMovesets();
      return;
    }
    // 生成参数标识符，用于检测是否为重复调用
    const selectedSpeciesName = species?.value.name;
    const rootSpeciesName = rootFormeSpecies.value.name;
    const movesetsPokemonName = shouldUseCurrentSpeciesForMovesets(
      selectedSpeciesName
    )
      ? selectedSpeciesName || rootSpeciesName
      : rootSpeciesName;
    const formatParams = [
      statsReg || "",
      currentRule || "",
      currentMonthTag || "",
      currentCutline || "",
      currentReg,
    ];
    const paramsKey = JSON.stringify([...formatParams, movesetsPokemonName]);
    const hasSelectionParams = Boolean(
      statsReg &&
        currentRule &&
        currentMonthTag &&
        currentCutline
    );
    const formatParamsKey = JSON.stringify(formatParams);
    const previousParamsKey = lastMovesetsParamsRef.current;
    let previousFormatParamsKey = "";
    if (previousParamsKey) {
      try {
        const previousParams = JSON.parse(previousParamsKey);
        if (Array.isArray(previousParams)) {
          previousFormatParamsKey = JSON.stringify(previousParams.slice(0, formatParams.length));
        }
      } catch {
        previousFormatParamsKey = "";
      }
    }
    const _disableAutoSelect = disableAutoSelectRef.current;
    const shouldSuppressAutoSelect =
      _disableAutoSelect &&
      (!previousParamsKey || previousFormatParamsKey === formatParamsKey);
    const disabledAutoSelectOptions = shouldSuppressAutoSelect
      ? disableAutoSelectOptionsRef.current
      : {};

    if (_disableAutoSelect) {
      disableAutoSelectRef.current = false;
      disableAutoSelectOptionsRef.current = {};
      setDisableAutoSelect(false);
      if (shouldSuppressAutoSelect) {
        resetUsageListUpdatedFlags();
      }
    }

    // 如果参数相同，跳过调用
    if (lastMovesetsParamsRef.current === paramsKey) {
      return;
    }

    if (hasSelectionParams) {
      if (pokemonUsageLoading || pokemonUsageParamsKey !== formatParamsKey) {
        return;
      }
    }

    const run = async () => {
      const pokemon = movesetsPokemonName;
      lastMovesetsParamsRef.current = paramsKey;
      const suppressionGenerationAtRequestStart =
        autoSelectSuppressionGenerationRef.current;
      const canAutoSelect = (option: keyof AutoSelectDisableOptions) =>
        !disabledAutoSelectOptions[option] &&
        suppressionGenerationAtRequestStart ===
          autoSelectSuppressionGenerationRef.current;

      try {
        setLoading(true);
        setError(null);
        const statsService = new UsagesService();

        // 并行获取所有类型的数据
        const [
          itemsData,
          movesData,
          teratypesData,
          abilitiesData,
          chaosNatureSpread1,
          chaosSpread2,
        ] = await Promise.all([
          statsService.getMovesetsData(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon,
            MovesetType.Item
          ),
          statsService.getMovesetsData(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon,
            MovesetType.Move
          ),
          statsService.getMovesetsData(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon,
            MovesetType.TeraType
          ),
          statsService.getMovesetsData(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon,
            MovesetType.Ability
          ),
          statsService.getChaosSpreads1Data(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon
          ),
          statsService.getChaosSpreads2Data(
            statsReg || "",
            currentRule || "",
            currentMonthTag || "",
            currentCutline || "",
            pokemon
          ),
        ]);

        if (cancelled) {
          return;
        }

        // 只有当数据不为null时才更新对应的使用率列表
        if (itemsData !== null) {
          setItemsUsageList(itemsData);
          if (canAutoSelect("items")) setItemsUsageListUpdated(true);
        }
        if (movesData !== null) {
          setMovesUsageList(movesData);
          if (canAutoSelect("moves")) setMovesUsageListUpdated(true);
        }
        if (teratypesData !== null) {
          setTeratypesUsageList(teratypesData);
          if (canAutoSelect("teratypes")) {
            setTeratypesUsageListUpdated(true);
          }
        }
        if (abilitiesData !== null) {
          setAbilitiesUsageList(abilitiesData);
          if (canAutoSelect("abilities")) {
            setAbilitiesUsageListUpdated(true);
          }
        }
        if (chaosNatureSpread1 !== null) {
          setChaosSpread1(chaosNatureSpread1);
          const metaBuilds =
            MetaBuildsUsage.getListFromChaos1(chaosNatureSpread1);
          setMetaBuildsUsageList(metaBuilds);
          if (canAutoSelect("metaBuilds")) {
            setMetaBuildsUsageListUpdated(true);
          }
        }
        if (chaosSpread2 !== null) {
          setChaosSpread2Data(chaosSpread2);
        }
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(
          err instanceof Error ? err.message : "errors.movesetsFetchFailed"
        );
        setEmptyMovesets();
        if (canAutoSelect("items")) {
          setItemsUsageListUpdated(true);
        }
        if (canAutoSelect("moves")) {
          setMovesUsageListUpdated(true);
        }
        if (canAutoSelect("teratypes")) {
          setTeratypesUsageListUpdated(true);
        }
        if (canAutoSelect("abilities")) {
          setAbilitiesUsageListUpdated(true);
        }
        if (canAutoSelect("metaBuilds")) {
          setMetaBuildsUsageListUpdated(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [
    currentReg,
    statsReg,
    checkingStatsReuse,
    currentRule,
    currentMonthTag,
    currentCutline,
    pokemonUsageLoading,
    pokemonUsageParamsKey,
    species,
    rootFormeSpecies,
    resetUsageListUpdatedFlags,
    setEmptyMovesets,
    setDisableAutoSelect,
    shouldUseCurrentSpeciesForMovesets,
  ]);

  const chaosSpread2 = useMemo(() => {
    const spreads: Map<StatID, Map<number, number>> = new Map();
    if (!chaosSpread2Data || !species) return spreads;
    const baseStats = species.value.baseStats;
    chaosSpread2Data.forEach((row) => {
      if (row.stat === null || row.stat === undefined) {
        return;
      }

      let stats = 0;
      let tag = row.stat as StatID;
      if (!tag) {
        return;
      }

      if (!spreads.has(tag)) {
        spreads.set(tag, new Map<number, number>());
      }

      const level = 50;
      const useChampionsSpreadFormula = calcGen === 0;
      stats = computeStat({
        base: baseStats[tag],
        iv: 31,
        ev: useChampionsSpreadFormula
          ? row.ev2 ?? championsActualEvToDisplayEv(row.ev ?? 0)
          : row.ev ?? 0,
        level,
        statId: tag,
        effect: row.effect,
        useChampionsSpreadFormula,
      });

      const statMap = spreads.get(tag)!;
      statMap.set(stats, (statMap.get(stats) || 0) + row.percentage);
    });

    return spreads;
  }, [species, chaosSpread2Data, calcGen]);

  return {
    disableAutoSelect,
    setDisableAutoSelect,
    itemsUsageList,
    itemsUsageListUpdated,
    setItemsUsageListUpdated,
    movesUsageList,
    movesUsageListUpdated,
    setMovesUsageListUpdated,
    teratypesUsageList,
    teratypesUsageListUpdated,
    setTeratypesUsageListUpdated,
    abilitiesUsageList,
    abilitiesUsageListUpdated,
    setAbilitiesUsageListUpdated,
    chaosSpread1,
    metaBuildsUsageList,
    metaBuildsUsageListUpdated,
    setMetaBuildsUsageListUpdated,
    chaosSpread2,
    loading,
    error,
  };
};

// 攻击者Movesets Provider
export const AttackerMovesetsProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const value = usePokemonMovesetsLogic("pokemon-attacker");

  return (
    <AttackerMovesetsContext.Provider value={value}>
      {children}
    </AttackerMovesetsContext.Provider>
  );
};

// 防御者Movesets Provider
export const DefenderMovesetsProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const value = usePokemonMovesetsLogic("pokemon-defender");

  return (
    <DefenderMovesetsContext.Provider value={value}>
      {children}
    </DefenderMovesetsContext.Provider>
  );
};

// 攻击者Movesets Hook
export const useAttackerMovesets = (): PokemonMovesetsContextType => {
  const context = useContext(AttackerMovesetsContext);
  if (context === undefined) {
    throw new Error(
      "useAttackerMovesets must be used within an AttackerMovesetsProvider"
    );
  }
  return context;
};

// 防御者Movesets Hook
export const useDefenderMovesets = (): PokemonMovesetsContextType => {
  const context = useContext(DefenderMovesetsContext);
  if (context === undefined) {
    throw new Error(
      "useDefenderMovesets must be used within a DefenderMovesetsProvider"
    );
  }
  return context;
};

// 兼容性Hook - 根据isAttacker参数返回对应的上下文
export const usePokemonMovesets = (
  isAttacker?: boolean
): PokemonMovesetsContextType => {
  const attackerContext = useContext(AttackerMovesetsContext);
  const defenderContext = useContext(DefenderMovesetsContext);

  if (isAttacker === true) {
    if (attackerContext === undefined) {
      throw new Error(
        "useAttackerMovesets must be used within an AttackerMovesetsProvider"
      );
    }
    return attackerContext;
  } else if (isAttacker === false) {
    if (defenderContext === undefined) {
      throw new Error(
        "useDefenderMovesets must be used within a DefenderMovesetsProvider"
      );
    }
    return defenderContext;
  } else {
    // 为了向后兼容，如果没有指定isAttacker，尝试返回任一可用的上下文
    if (attackerContext !== undefined) {
      return attackerContext;
    }
    if (defenderContext !== undefined) {
      return defenderContext;
    }
    throw new Error(
      "usePokemonMovesets must be used within a PokemonMovesetsProvider"
    );
  }
};

// 保持原有的PokemonMovesetsProvider作为兼容性导出
export const PokemonMovesetsProvider = AttackerMovesetsProvider;
