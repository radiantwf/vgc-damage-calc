import React, {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useState,
  ReactNode,
  useMemo,
} from "react";
import { UsagesService } from "../services/usages.service";
import { PokemonUsage } from "../models/showndown.model";
import { useFormats } from "./FormatsContext";

interface PokemonUsageContextType {
  pokemonUsageList: PokemonUsage[];
  pokemonUsageParamsKey: string;
  pokemonUsageListUpdatedAttacker: boolean;
  pokemonUsageListUpdatedDefender: boolean;
  setPokemonUsageListUpdatedAttacker: (updated: boolean) => void;
  setPokemonUsageListUpdatedDefender: (updated: boolean) => void;
  loading: boolean;
  error: string | null;
}

const PokemonUsageContext = createContext<PokemonUsageContextType | undefined>(
  undefined
);

export const PokemonUsageProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [pokemonUsageList, setPokemonUsageList] = useState<PokemonUsage[]>([]);
  const [pokemonUsageParamsKey, setPokemonUsageParamsKey] = useState("");
  const [pokemonUsageListUpdated, setPokemonUsageListUpdatedState] = useState<
    boolean[]
  >([false, false]);
  const setPokemonUsageListUpdatedAttacker = useCallback((updated: boolean) => {
    setPokemonUsageListUpdatedState((prev) => [updated, prev[1]]);
  }, []);
  const setPokemonUsageListUpdatedDefender = useCallback((updated: boolean) => {
    setPokemonUsageListUpdatedState((prev) => [prev[0], updated]);
  }, []);
  const pokemonUsageListUpdatedAttacker = useMemo(
    () => pokemonUsageListUpdated[0],
    [pokemonUsageListUpdated]
  );
  const pokemonUsageListUpdatedDefender = useMemo(
    () => pokemonUsageListUpdated[1],
    [pokemonUsageListUpdated]
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { currentReg, statsReg, currentRule, currentMonthTag, currentCutline, checkingStatsReuse } =
    useFormats();

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!statsReg || !currentRule || !currentMonthTag || !currentCutline) {
        setPokemonUsageList([]);
        setPokemonUsageParamsKey("");
        setPokemonUsageListUpdatedState([false, false]);
        setError(null);
        setLoading(checkingStatsReuse);
        return;
      }
      const paramsKey = JSON.stringify([
        statsReg,
        currentRule,
        currentMonthTag,
        currentCutline,
        currentReg,
      ]);
      setLoading(true);
      setError(null);
      try {
        const statsService = new UsagesService();
        const usageData = await statsService.getShowdownUsage(
          statsReg,
          currentRule,
          currentMonthTag,
          currentCutline,
        );
        if (!cancelled) {
          setPokemonUsageList(usageData);
          setPokemonUsageParamsKey(paramsKey);
          setPokemonUsageListUpdatedState([true, true]);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "errors.pokemonUsageFetchFailed"
          );
          setPokemonUsageList([]);
          setPokemonUsageParamsKey(paramsKey);
          setPokemonUsageListUpdatedState([true, true]);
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
  }, [currentReg, statsReg, currentRule, currentMonthTag, currentCutline, checkingStatsReuse]);

  const value: PokemonUsageContextType = {
    pokemonUsageList,
    pokemonUsageParamsKey,
    pokemonUsageListUpdatedAttacker,
    pokemonUsageListUpdatedDefender,
    setPokemonUsageListUpdatedAttacker,
    setPokemonUsageListUpdatedDefender,
    loading: loading || checkingStatsReuse,
    error,
  };

  return (
    <PokemonUsageContext.Provider value={value}>
      {children}
    </PokemonUsageContext.Provider>
  );
};

export const usePokemonUsage = (): PokemonUsageContextType => {
  const context = useContext(PokemonUsageContext);
  if (context === undefined) {
    throw new Error(
      "usePokemonUsage must be used within a PokemonUsageProvider"
    );
  }
  return context;
};
