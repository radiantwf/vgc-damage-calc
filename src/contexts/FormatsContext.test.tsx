import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { usagesService } from "../services/usages.service";
import { ShowdownDataService } from "../services/showdown.utils/showdown.data.service";
import { FormatsProvider, useFormats } from "./FormatsContext";
import { AttackerMovesetsProvider, useAttackerMovesets } from "./PokemonMovesetsContext";
import { PokemonUsageProvider, usePokemonUsage } from "./PokemonUsageContext";

jest.mock("../services/showdown.utils/showdown.data.service", () => ({
  ShowdownDataService: { setCurrentGameEnv: jest.fn(), getPokemonSpecies: jest.fn() },
}));

const regC = "Gen9ChampionsVGC2026RegMC";
const regD = "Gen9ChampionsVGC2026RegMD";
const regSV = "Gen9VGC2025RegI";
const statsRow = { pokemon: "Pikachu", percentage: 0.25, rank: 1 };
const originalFetch = globalThis.fetch;
const fetchMock = jest.fn();

const response = (data: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => ({ data }),
});

const setup = async ({
  nativeMonths = [] as string[],
  nativeUsage = (_url: string) => response([]),
} = {}) => {
  const formats = {
    games: { Gen9ChampionsVGC: "Champions,9", Gen9VGC: "SV,9" },
    regs: {
      "2026-10": [regC, regSV],
      "2026-11": [regC],
      ...Object.fromEntries(nativeMonths.map((month) => [month, [regD]])),
    },
    rules: { [regC]: ["BO1", "BO3"], [regD]: ["BO1", "BO3"], [regSV]: ["BO1"] },
    cutlines: ["1760", "1500"],
  };
  fetchMock.mockImplementation(async (url: string) => {
    if (url.endsWith("/formats")) return response(formats);
    if (url.includes(regD.toLowerCase())) return nativeUsage(url);
    return response(url.endsWith("/usage") ? [statsRow] : []);
  });
  const wrapper: React.FC<React.PropsWithChildren> = ({ children }) => (
    <FormatsProvider>
      <PokemonUsageProvider>
        <AttackerMovesetsProvider>{children}</AttackerMovesetsProvider>
      </PokemonUsageProvider>
    </FormatsProvider>
  );
  const { result } = renderHook(() => ({
    formats: useFormats(),
    usage: usePokemonUsage(),
    movesets: useAttackerMovesets(),
  }), { wrapper });
  await waitFor(() => expect(result.current.usage.pokemonUsageParamsKey).not.toBe(""));
  return result;
};

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

it("defaults to the first regulation and uses only the source's newest month", async () => {
  const result = await setup();
  expect(result.current.formats.regList).toEqual([regD, regC]);
  expect(result.current.formats).toMatchObject({
    currentReg: regD,
    statsReg: regC,
    reusedStats: { reg: regC, month: "2026-11" },
    monthTagList: ["2026-11"],
  });
  expect(ShowdownDataService.setCurrentGameEnv).toHaveBeenLastCalledWith("Champions", 9, regD);
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
  expect(fetchMock).toHaveBeenLastCalledWith(
    expect.stringContaining(`/2026-11/${regC.toLowerCase()}bo3/1760/usage`),
    expect.anything(),
  );

  act(() => result.current.formats.setCurrentRule("BO1"));
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
  expect(fetchMock).toHaveBeenLastCalledWith(
    expect.stringContaining(`/2026-11/${regC.toLowerCase()}/1760/usage`),
    expect.anything(),
  );
  act(() => result.current.formats.setCurrentMonthTag("2026-10"));
  expect(result.current.formats.currentMonthTag).toBe("2026-11");

  act(() => result.current.formats.setCurrentReg(regC));
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
  expect(result.current.formats.reusedStats).toBeUndefined();
  expect(result.current.formats.monthTagList).toEqual(["2026-11", "2026-10"]);
});

it("keeps a manually selected regulation when refreshing the data", async () => {
  const result = await setup();
  act(() => result.current.formats.setCurrentReg(regC));
  await act(async () => { await result.current.formats.refreshData(); });
  expect(result.current.formats.regList[0]).toBe(regD);
  expect(result.current.formats.currentReg).toBe(regC);
  expect(result.current.formats.reusedStats).toBeUndefined();
});

it("switches the calculator generation without changing the Showdown generation", async () => {
  const result = await setup();
  expect(result.current.formats).toMatchObject({ currentGame: "Champions", currentGen: 9, calcGen: 0 });
  act(() => result.current.formats.setCurrentGame("SV"));
  expect(result.current.formats).toMatchObject({ currentGame: "SV", currentGen: 9, calcGen: 9 });
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
  act(() => result.current.formats.setCurrentGame("Champions"));
  expect(result.current.formats).toMatchObject({ currentGame: "Champions", currentGen: 9, calcGen: 0 });
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
});

it("does not reuse stats when another indexed month, rule or cutline has native data", async () => {
  const result = await setup({
    nativeMonths: ["2027-01", "2026-12"],
    nativeUsage: (url) => response(
      url.endsWith(`/2026-12/${regD.toLowerCase()}/1500/usage`) ? [statsRow] : [],
    ),
  });
  expect(result.current.formats.statsReg).toBe(regD);
  expect(result.current.formats.monthTagList).toEqual(["2027-01", "2026-12"]);
  expect(result.current.formats.reusedStats).toBeUndefined();
  const usageUrls = fetchMock.mock.calls.map(([url]) => url).filter((url) => url.endsWith("/usage"));
  expect(usageUrls.every((url) => url.includes(regD.toLowerCase()))).toBe(true);
});

it("requests movesets and stat spreads from the same reused regulation and month", async () => {
  const result = await setup();
  const species = { value: { name: "Pikachu" } };
  act(() => {
    window.dispatchEvent(new CustomEvent("pokemonSpeciesChanged", {
      detail: { side: "pokemon-attacker", species, root: species },
    }));
  });
  await waitFor(() => expect(result.current.movesets.itemsUsageListUpdated).toBe(true));
  expect(result.current.movesets.loading).toBe(false);
  const urls = fetchMock.mock.calls.map(([url]) => url);
  for (const endpoint of ["items?all=true", "moves?all=true", "teratypes?all=true",
    "abilities?all=true", "spreads1", "spreads2"]) {
    expect(urls).toContainEqual(expect.stringContaining(
      `/2026-11/${regC.toLowerCase()}bo3/1760/Pikachu/${endpoint}`,
    ));
  }
  expect(urls.every((url) => !url.includes(regD.toLowerCase()))).toBe(true);
});

it("reuses stats when the indexed native usage responses are all empty", async () => {
  const result = await setup({ nativeMonths: ["2026-12"] });
  expect(result.current.formats.statsReg).toBe(regC);
  expect(result.current.formats.monthTagList).toEqual(["2026-11"]);
  expect(result.current.usage.pokemonUsageList).toHaveLength(1);
});

it("does not treat server failures as proof that native stats are missing", async () => {
  fetchMock.mockResolvedValue(response(null, 500));
  await expect(usagesService.hasShowdownStats(regD, ["2026-12"], ["BO3"], ["1760"]))
    .resolves.toBeUndefined();
});

it("drops the reused month after refreshing the index with available native stats", async () => {
  const result = await setup();
  fetchMock.mockImplementation(async (url: string) => url.endsWith("/formats")
    ? response({
        games: { Gen9ChampionsVGC: "Champions,9" },
        regs: { "2026-11": [regC], "2026-12": [regD] },
        rules: { [regC]: ["BO1"], [regD]: ["BO1"] },
        cutlines: ["1760"],
      })
    : response([statsRow]));

  await act(async () => { await result.current.formats.refreshData(); });
  await waitFor(() => expect(result.current.formats.statsReg).toBe(regD));
  await waitFor(() => expect(result.current.usage.loading).toBe(false));
  expect(result.current.formats.monthTagList).toEqual(["2026-12"]);
  expect(result.current.formats.regList).toEqual([regD, regC]);
  expect(result.current.formats.reusedStats).toBeUndefined();
});