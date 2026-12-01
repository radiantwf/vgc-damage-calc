import React, { useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import "./PokemonInfoColumn2.css";
import EditAreaProps from "../../../Props/EditAreaProps";
import SearchableDropdown, {
  DropdownItem,
} from "../../../../../widgets/SearchableDropdown/SearchableDropdown";
import { ShowdownDataService } from "../../../../../../services/showdown.utils/showdown.data.service";
import { usePokemonMovesets } from "../../../../../../contexts/PokemonMovesetsContext";
import {
  usePokemonState,
  BoostedStatOption,
} from "../../../../../../contexts/PokemonStateContext";
import { AppPinyin, normalizeString } from "../../../../../../utils";
import {
  getTypeColor,
  getTypeTextColor,
} from "../../../../../../utils/type.colors";
import { useLanguage } from "../../../../../../contexts/LanguageContext";
import { usePokemonTranslation } from "../../../../../../contexts/usePokemonTranslation";
import { AbilityData } from "../../../../../../vendors/smogon/pokemon-showdown/sim/dex-abilities";

const PokemonInfoColumn2: React.FC<EditAreaProps> = ({ isAttacker }) => {
  const tabBase = isAttacker ? 320000 : 330000;
  const { t } = useTranslation();
  const { translateAbility, translateType } = usePokemonTranslation();
  const {
    abilitiesUsageList,
    abilitiesUsageListUpdated,
    setAbilitiesUsageListUpdated,
  } = usePokemonMovesets(isAttacker);
  const { language } = useLanguage();

  // 使用新的Pokemon状态管理
  const {
    pokemonSpecies,
    ability,
    setAbility,
    supremeOverlordAlliesFainted,
    setSupremeOverlordAlliesFainted,
    boostedStat,
    setBoostedStat,
    intimidateActived,
    setIntimidateActived,
  } = usePokemonState(isAttacker);

  // AbilityDropdownItem组件
  const AbilityDropdownItem = useMemo(
    () =>
      ({ item }: { item: DropdownItem }) => {
        const usagePercentage = (abilitiesUsageList || []).find(
          (usage) => normalizeString(usage.name) === normalizeString(item.key)
        )?.usage;
        // 检查特性是否在宝可梦的可用特性列表中
        const abilityTag = normalizeString(item.key);
        let isAvailable = false;
        if (pokemonSpecies) {
          isAvailable =
            abilityTag === normalizeString(pokemonSpecies.value.abilities[0]) ||
            abilityTag ===
              normalizeString(pokemonSpecies.value.abilities[1] || "") ||
            abilityTag ===
              normalizeString(pokemonSpecies.value.abilities["H"] || "");
        }

        return (
          <div
            className={`pi_col2-ability-dropdown-item ${
              !isAvailable ? "pi_col2-ability-unavailable" : ""
            }`}
          >
            <div className="pi_col2-ability-dropdown-name">
              {translateAbility((item.value as AbilityData).name || item.key)}
            </div>
            {usagePercentage !== undefined && (
              <div className="pi_col2-ability-dropdown-usage">
                {usagePercentage.toFixed(3)}%
              </div>
            )}
          </div>
        );
      },
    [pokemonSpecies, abilitiesUsageList, translateAbility]
  );

  // 获取当前宝可梦的属性信息
  const pokemonTypes = useMemo(() => {
    if (!pokemonSpecies) return [];
    return pokemonSpecies.value.types || [];
  }, [pokemonSpecies, translateType]);

  // 获取特性列表并根据使用率排序
  const abilityDropdownItems: DropdownItem[] = useMemo(() => {
    const abilities = ShowdownDataService.AbilitiesList(pokemonSpecies?.value);
    if (!abilities) {
      return [];
    }

    const abilitiesMap: Record<string, number> = {};
    if (pokemonSpecies) {
      abilitiesMap[normalizeString(pokemonSpecies.value.abilities[0])] = 9;
      if (pokemonSpecies.value.abilities[1]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities[1])] = 8;
      }
      if (pokemonSpecies.value.abilities["H"]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities["H"])] = 2;
      }
      if (pokemonSpecies.value.abilities["S"]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities["S"])] = 1;
      }
    }

    const sortedList = Object.entries(abilities).sort(([a], [b]) => {
      const rangeA = abilitiesMap[a] || 0;
      const rangeB = abilitiesMap[b] || 0;
      return rangeB - rangeA; // 按范围降序排列（范围越大越靠前）
    });

    // 只有当abilitiesUsageList有内容时才使用使用率排序
    if (abilitiesUsageList && abilitiesUsageList.length > 0) {
      // 创建使用率映射
      const usageMap = new Map<string, number>();
      abilitiesUsageList.forEach((usage) => {
        usageMap.set(normalizeString(usage.name), usage.usage);
      });

      const tempSortedList = sortedList.sort(([a], [b]) => {
        let usageA = usageMap.get(normalizeString(a)) || 0;
        let usageB = usageMap.get(normalizeString(b)) || 0;
        if (usageA > 0 && !abilitiesMap[a]) {
          usageA = 0.00000000000000001;
        } else if (usageA === 0 && abilitiesMap[a]) {
          usageA = 0.00000000000000002;
        }
        if (usageB > 0 && !abilitiesMap[b]) {
          usageB = 0.00000000000000001;
        } else if (usageB === 0 && abilitiesMap[b]) {
          usageB = 0.00000000000000002;
        }
        return usageB - usageA; // 按使用率降序排列（使用率越高越靠前）
      });

      return tempSortedList.map((ability) => {
        const abilityName = (ability[1] as AbilityData).name || ability[0];
        const translatedAbility = translateAbility(abilityName);
        const searchKey = `${abilityName}|${translatedAbility}${
          language === "zh"
            ? `|${AppPinyin.getSearchKeywords(translatedAbility)}`
            : ""
        }`;
        // 检查特性是否在宝可梦的可用特性列表中
        const isAvailable = pokemonSpecies?.value.abilities
          ? Object.values(pokemonSpecies.value.abilities).some(
              (speciesAbility) =>
                typeof speciesAbility === "string" &&
                typeof abilityName === "string" &&
                speciesAbility.toLowerCase() === abilityName.toLowerCase()
            )
          : true;
        return {
          key: abilityName,
          value: ability[1],
          searchKey: searchKey,
          displayContentFC: translatedAbility,
          dropdownItemFC: AbilityDropdownItem,
          isAvailable: isAvailable,
        };
      });
    }
    return sortedList.map((ability) => {
      const abilityName = (ability[1] as AbilityData).name || ability[0];
      const translatedAbility = translateAbility(abilityName);
      const searchKey = `${abilityName}|${translatedAbility}${
        language === "zh"
          ? `|${AppPinyin.getSearchKeywords(translatedAbility)}`
          : ""
      }`;
      // 检查特性是否在宝可梦的可用特性列表中
      const isAvailable = pokemonSpecies?.value.abilities
        ? Object.values(pokemonSpecies.value.abilities).some(
            (speciesAbility) =>
              typeof speciesAbility === "string" &&
              typeof abilityName === "string" &&
              speciesAbility.toLowerCase() === abilityName.toLowerCase()
          )
        : true;
      return {
        key: abilityName,
        value: ability[1],
        searchKey: searchKey,
        displayContentFC: translatedAbility,
        dropdownItemFC: AbilityDropdownItem,
        isAvailable: isAvailable,
      };
    });
  }, [pokemonSpecies, AbilityDropdownItem]);

  const options: BoostedStatOption[] = [
    "inactive",
    "auto",
    "atk",
    "def",
    "spa",
    "spd",
    "spe",
  ];

  const BoostedStatDropdownItem = useMemo(
    () =>
      ({ item }: { item: DropdownItem }) => {
        return (
          <div className={`pi_col2-pokemon-boosted-stat-item`}>
            {t(`pokemon.boostedStat.${item.value}`)}
          </div>
        );
      },
    [t]
  );

  const SupremeOverlordDropdownItem = useMemo(
    () =>
      ({ item }: { item: DropdownItem }) => {
        return (
          <div className={`pi_col2-pokemon-boosted-stat-item`}>
            {t("pokemon.supremeOverlordAlliesFainted.option", {
              count: item.value as number,
            })}
          </div>
        );
    },
    [t]
  );

  const supremeOverlordOptions: DropdownItem[] = useMemo(() => {
    return Array.from({ length: 6 }, (_, fainted) => {
      const label = t("pokemon.supremeOverlordAlliesFainted.option", {
        count: fainted,
      });
      return {
        key: String(fainted),
        value: fainted,
        searchKey: `${fainted}|${label}${
          language === "zh" ? `|${AppPinyin.getSearchKeywords(label)}` : ""
        }`,
        displayContentFC: label,
        dropdownItemFC: SupremeOverlordDropdownItem,
      };
    });
  }, [SupremeOverlordDropdownItem, language, t]);
  // 增强属性选项
  const boostedStatOptions = useMemo(() => {
    return options.map((option) => ({
      key: option,
      value: option,
      searchKey: `${option}|${t(`pokemon.boostedStat.${option}`)}${
        language === "zh"
          ? `|${AppPinyin.getSearchKeywords(
              t(`pokemon.boostedStat.${option}`)
            )}`
          : ""
      }`,
      displayContentFC: t(`pokemon.boostedStat.${option}`),
      dropdownItemFC: BoostedStatDropdownItem,
    }));
  }, [t, language]);

  // 检查是否应该显示增强能量下拉框
  const shouldShowBoostedStat = useMemo(() => {
    return (
      ability?.name === "Protosynthesis" || ability?.name === "Quark Drive"
    );
  }, [ability]);

  // 检查是否应该显示是否激活威吓特性开关
  const shouldShowIntimidateSwitch = useMemo(() => {
    return ability?.name === "Intimidate";
  }, [ability]);

  const shouldShowSupremeOverlordAlliesFainted = useMemo(() => {
    return ability?.name === "Supreme Overlord";
  }, [ability]);

  // 当特性下拉列表更新时，自动选择第一个特性
  useEffect(() => {
    const abilitiesMap: Record<string, number> = {};
    if (pokemonSpecies) {
      abilitiesMap[normalizeString(pokemonSpecies.value.abilities[0])] = 9;
      if (pokemonSpecies.value.abilities[1]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities[1])] = 8;
      }
      if (pokemonSpecies.value.abilities["H"]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities["H"])] = 2;
      }
      if (pokemonSpecies.value.abilities["S"]) {
        abilitiesMap[normalizeString(pokemonSpecies.value.abilities["S"])] = 1;
      }
    }
    if (!abilitiesMap[normalizeString(ability?.name || "")]) {
      const value = abilityDropdownItems[0].value;
      setAbility(value);
    }
    if (!abilitiesUsageListUpdated) {
      return;
    }
    setAbilitiesUsageListUpdated(false);
    if (abilityDropdownItems.length > 0) {
      const value = abilityDropdownItems[0].value;
      setAbility(value);
    } else {
      setAbility(undefined);
    }
  }, [
    abilitiesUsageListUpdated,
    ability,
    abilityDropdownItems,
    pokemonSpecies,
    setAbility,
    setAbilitiesUsageListUpdated,
  ]);

  return (
    <div>
      <div className="pi_col2-column">
        <div className="pi_col2-pokemon-type-area">
          {pokemonTypes.length > 0 ? (
            pokemonTypes.map((type, index) => (
              <div
                key={index}
                className={
                  pokemonTypes.length === 1
                    ? "pi_col2-pokemon-type-full"
                    : index === 0
                      ? "pi_col2-pokemon-type-half-left"
                      : "pi_col2-pokemon-type-half-right"
                }
                style={{
                  backgroundColor: getTypeColor(type),
                  color: getTypeTextColor(type),
                }}
              >
                {translateType(type)}
              </div>
            ))
          ) : (
            <div className="pi_col2-pokemon-type-placeholder">
              {t("pokemon.types")}
            </div>
          )}
        </div>
        <div className="pi_col2-space-row" />
        <div className="pi_col2-pokemon-ability-area">
          <div className="pi_col2-pokemon-ability-label">
            {t("pokemon.ability")}
          </div>
          <SearchableDropdown
            items={abilityDropdownItems}
            value={ability}
            onChange={(value) => {
              setAbility(value);
            }}
            placeholder={t("pokemon.selectAbility")}
            className="pi_col2-pokemon-ability"
            dropdownClassName="pi_col2-ability-dropdown"
            isTextEditable={true}
            showDropdownButton={false}
            tabIndex={tabBase + 3}
          />
          {shouldShowSupremeOverlordAlliesFainted && (
            <SearchableDropdown
              items={supremeOverlordOptions}
              value={supremeOverlordAlliesFainted}
              onChange={(value) => {
                setSupremeOverlordAlliesFainted(value as number);
              }}
              placeholder={t("pokemon.supremeOverlordAlliesFainted.placeholder")}
              className="pi_col2-pokemon-boosted-stat"
              dropdownClassName="pi_col2-boosted-stat-dropdown"
              isTextEditable={false}
              showDropdownButton={true}
              tabIndex={tabBase + 4}
            />
          )}
          {shouldShowBoostedStat && (
            <SearchableDropdown
              items={boostedStatOptions}
              value={boostedStat}
              onChange={(value) => {
                setBoostedStat(value as BoostedStatOption);
              }}
              placeholder={t("pokemon.boostedStat.placeholder")}
              className="pi_col2-pokemon-boosted-stat"
              dropdownClassName="pi_col2-boosted-stat-dropdown"
              isTextEditable={false}
              showDropdownButton={true}
              tabIndex={tabBase + 5}
            />
          )}
          {shouldShowIntimidateSwitch && (
            <div className="pi_col2-pokemon-intimidate-switch">
              <input
                id={`intimidate-switch-${isAttacker ? "attacker" : "defender"}`}
                tabIndex={tabBase + 6}
                type="checkbox"
                className="pi_col2-switch-input"
                checked={intimidateActived}
                onChange={(e) => {
                  setIntimidateActived(e.target.checked);
                }}
              />
              <label
                htmlFor={`intimidate-switch-${
                  isAttacker ? "attacker" : "defender"
                }`}
                className="pi_col2-switch-label"
              ></label>
            </div>
          )}
          {!shouldShowSupremeOverlordAlliesFainted &&
            !shouldShowBoostedStat &&
            !shouldShowIntimidateSwitch && (
            <div className="pi_col2-pokemon-boosted-stat" />
            )}
        </div>
      </div>
    </div>
  );
};

export default PokemonInfoColumn2;
