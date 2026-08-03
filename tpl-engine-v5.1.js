(function () {
  "use strict";

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function interval(grid, value) {
    const bounded = clamp(value, grid[0], grid[grid.length - 1]);
    let lower = 0;
    while (lower < grid.length - 2 && bounded > grid[lower + 1]) {
      lower += 1;
    }
    const upper = Math.min(lower + 1, grid.length - 1);
    const span = grid[upper] - grid[lower];
    return {
      lower,
      upper,
      fraction: span > 0 ? (bounded - grid[lower]) / span : 0,
      bounded,
      clamped: bounded !== value,
    };
  }

  function bilinear(rowGrid, columnGrid, rows, rowValue, columnValue) {
    const row = interval(rowGrid, rowValue);
    const column = interval(columnGrid, columnValue);
    const q00 = rows[row.lower][column.lower];
    const q01 = rows[row.lower][column.upper];
    const q10 = rows[row.upper][column.lower];
    const q11 = rows[row.upper][column.upper];
    const lowerValue = q00 * (1 - column.fraction) + q01 * column.fraction;
    const upperValue = q10 * (1 - column.fraction) + q11 * column.fraction;
    return {
      value: lowerValue * (1 - row.fraction) + upperValue * row.fraction,
      clamped: row.clamped || column.clamped,
    };
  }

  function create(model, completedFitModel) {
    if (!model || model.schemaVersion !== 3 || model.modelRole !== "prospective_gpx_route_prediction") {
      throw new Error("The v5.1 Terrain Pace Lab route model is missing or invalid.");
    }
    if (
      !completedFitModel ||
      completedFitModel.schemaVersion !== 2 ||
      completedFitModel.modelRole !== "completed_fit_flat_equivalent_estimation"
    ) {
      throw new Error("The v5.1 completed-FIT model is missing or invalid.");
    }

    const power = model.independentPower;
    const downhill = model.downhillControl;
    const uphill = model.uphillPacingControl;
    const completedRun = completedFitModel.parameters;
    const gradeDomain = model.gradePaceLookup.gradeDomainPct;
    const paceGrid = downhill.flatPaceGridSecPerKm;
    const descentGrid = downhill.downhillMagnitudeGridPct;
    const supportedSurfaceKeys = ["tarmac", "gravel", "hard_trail", "wet_grass"];

    if (
      !completedRun ||
      !Number.isFinite(completedRun.uphillScale) ||
      completedRun.uphillScale < 0
    ) {
      throw new Error("The completed-run FIT adjustment is missing or invalid.");
    }

    function minettiCost(gradeFraction) {
      const [a5, a4, a3, a2, a1, a0] =
        power.minettiPolynomialCoefficientsDescendingPower;
      const value =
        a5 * gradeFraction ** 5 +
        a4 * gradeFraction ** 4 +
        a3 * gradeFraction ** 3 +
        a2 * gradeFraction ** 2 +
        a1 * gradeFraction +
        a0;
      return Math.max(value, 0.35);
    }

    function componentPower(speedMS, gradePct) {
      const metabolic = minettiCost(gradePct / 100) * speedMS;
      const aerodynamic =
        0.5 *
        power.airDensityKgM3 *
        power.CdAPerKgM2Kg *
        Math.max(speedMS, 0) ** 3;
      return Math.max(metabolic + aerodynamic, 0.25);
    }

    function physicsLimitedSpeed(flatPaceSecPerKm, gradePct) {
      const flatSpeed = 1000 / flatPaceSecPerKm;
      const targetPower = componentPower(flatSpeed, 0);
      let lower = 0.05;
      let upper = 20;
      for (let iteration = 0; iteration < 64; iteration += 1) {
        const midpoint = (lower + upper) / 2;
        if (componentPower(midpoint, gradePct) > targetPower) {
          upper = midpoint;
        } else {
          lower = midpoint;
        }
      }
      return (lower + upper) / 2;
    }

    function completedRunComponentPower(speedMS, gradePct) {
      const flatCost = minettiCost(0);
      const rawCost = minettiCost(gradePct / 100);
      const metabolicCost =
        gradePct > 0
          ? flatCost + completedRun.uphillScale * (rawCost - flatCost)
          : rawCost;
      const metabolic = metabolicCost * speedMS;
      const aerodynamic =
        0.5 *
        power.airDensityKgM3 *
        power.CdAPerKgM2Kg *
        Math.max(speedMS, 0) ** 3;
      return Math.max(metabolic + aerodynamic, 0.25);
    }

    function completedRunPhysicsLimitedSpeed(flatPaceSecPerKm, gradePct) {
      const flatSpeed = 1000 / flatPaceSecPerKm;
      const targetPower = completedRunComponentPower(flatSpeed, 0);
      let lower = 0.05;
      let upper = 20;
      for (let iteration = 0; iteration < 64; iteration += 1) {
        const midpoint = (lower + upper) / 2;
        if (completedRunComponentPower(midpoint, gradePct) > targetPower) {
          upper = midpoint;
        } else {
          lower = midpoint;
        }
      }
      return (lower + upper) / 2;
    }

    function downhillRows(mode) {
      return mode === "Performance"
        ? downhill.provisionalQ75SpeedRatioRows
        : downhill.typicalQ50SpeedRatioRows;
    }

    function climbScale(climbDistanceM) {
      return clamp(
        uphill.intercept +
          uphill.logSlope * Math.log1p(Math.max(0, climbDistanceM) / 100),
        0,
        1,
      );
    }

    function gradeMultiplier(
      flatPaceSecPerKm,
      gradePct,
      mode,
      climbDistanceM,
    ) {
      const boundedGrade = clamp(gradePct, gradeDomain[0], gradeDomain[1]);
      const flatSpeed = 1000 / flatPaceSecPerKm;
      const physicsSpeed = physicsLimitedSpeed(
        flatPaceSecPerKm,
        boundedGrade,
      );
      let multiplier = flatSpeed / physicsSpeed;
      let downhillControlBinding = false;
      let gridClamped = false;

      if (boundedGrade < 0) {
        const control = bilinear(
          paceGrid,
          descentGrid,
          downhillRows(mode),
          flatPaceSecPerKm,
          -boundedGrade,
        );
        const controlMultiplier = 1 / control.value;
        downhillControlBinding = controlMultiplier > multiplier;
        multiplier = Math.max(multiplier, controlMultiplier);
        gridClamped = control.clamped;
      } else if (boundedGrade > 0) {
        multiplier =
          1 + climbScale(climbDistanceM) * (multiplier - 1);
      }

      return {
        multiplier,
        gradePct: boundedGrade,
        gradeClamped: boundedGrade !== gradePct,
        paceClamped:
          flatPaceSecPerKm < paceGrid[0] ||
          flatPaceSecPerKm > paceGrid[paceGrid.length - 1],
        gridClamped,
        downhillControlBinding,
        climbScale:
          boundedGrade > 0 ? climbScale(climbDistanceM) : null,
        longClimb:
          boundedGrade > 0 &&
          climbDistanceM > uphill.wellSupportedThroughClimbDistanceM,
      };
    }

    function surfaceFactor(chunk) {
      const mix = chunk.surfaceMix || null;
      if (mix) {
        let factor = 1;
        for (const key of ["gravel", "hard_trail", "wet_grass"]) {
          const proportion = clamp(Number(mix[key]) || 0, 0, 1);
          factor +=
            proportion * (model.surfaceEffortMultipliers[key] - 1);
        }
        return Math.max(factor, 0.5);
      }
      const key = chunk.dominantSurface;
      return supportedSurfaceKeys.includes(key)
        ? model.surfaceEffortMultipliers[key]
        : 1;
    }

    function completedRunGradeMultiplier(
      flatPaceSecPerKm,
      gradePct,
      mode = "Typical",
    ) {
      const boundedGrade = clamp(gradePct, gradeDomain[0], gradeDomain[1]);
      if (boundedGrade <= 0) {
        const inherited = gradeMultiplier(
          flatPaceSecPerKm,
          boundedGrade,
          mode,
          0,
        );
        return {
          ...inherited,
          fitEnergeticUphill: false,
          fitUphillScale: null,
          climbScale: null,
          longClimb: false,
        };
      }
      const flatSpeed = 1000 / flatPaceSecPerKm;
      const gradeSpeed = completedRunPhysicsLimitedSpeed(
        flatPaceSecPerKm,
        boundedGrade,
      );
      return {
        multiplier: flatSpeed / gradeSpeed,
        gradePct: boundedGrade,
        gradeClamped: boundedGrade !== gradePct,
        paceClamped:
          flatPaceSecPerKm < paceGrid[0] ||
          flatPaceSecPerKm > paceGrid[paceGrid.length - 1],
        gridClamped: false,
        downhillControlBinding: false,
        climbScale: null,
        longClimb: false,
        fitEnergeticUphill: true,
        fitUphillScale: completedRun.uphillScale,
      };
    }

    function predictCompletedRun(
      flatPaceSecPerKm,
      gradePct,
      chunk,
      mode = "Typical",
    ) {
      const grade = completedRunGradeMultiplier(
        flatPaceSecPerKm,
        gradePct,
        mode,
      );
      const surface = surfaceFactor(chunk);
      const predictedPaceSecPerKm =
        flatPaceSecPerKm * grade.multiplier * surface;
      return {
        ...grade,
        mode,
        surfaceFactor: surface,
        predictedPaceSecPerKm,
        totalMultiplier: grade.multiplier * surface,
        gradeCostSecPerKm:
          flatPaceSecPerKm * (grade.multiplier - 1),
        surfaceCostSecPerKm:
          predictedPaceSecPerKm -
          flatPaceSecPerKm * grade.multiplier,
      };
    }

    function predict(
      flatPaceSecPerKm,
      gradePct,
      chunk,
      mode = "Typical",
      climbDistanceM = 0,
    ) {
      const grade = gradeMultiplier(
        flatPaceSecPerKm,
        gradePct,
        mode,
        climbDistanceM,
      );
      const surface = surfaceFactor(chunk);
      const predictedPaceSecPerKm =
        flatPaceSecPerKm * grade.multiplier * surface;
      return {
        ...grade,
        mode,
        surfaceFactor: surface,
        predictedPaceSecPerKm,
        totalMultiplier: grade.multiplier * surface,
        gradeCostSecPerKm:
          flatPaceSecPerKm * (grade.multiplier - 1),
        surfaceCostSecPerKm:
          predictedPaceSecPerKm -
          flatPaceSecPerKm * grade.multiplier,
      };
    }

    function invertFlatPace(
      observedPaceSecPerKm,
      gradePct,
      chunk,
      mode = "Typical",
      climbDistanceM = 0,
    ) {
      let lower = paceGrid[0];
      let upper = paceGrid[paceGrid.length - 1];
      const lowerPrediction = predict(
        lower,
        gradePct,
        chunk,
        mode,
        climbDistanceM,
      );
      const upperPrediction = predict(
        upper,
        gradePct,
        chunk,
        mode,
        climbDistanceM,
      );
      let boundary = null;
      if (observedPaceSecPerKm <= lowerPrediction.predictedPaceSecPerKm) {
        boundary = "fast";
        return {
          flatPaceSecPerKm: lower,
          boundary,
          prediction: lowerPrediction,
        };
      }
      if (observedPaceSecPerKm >= upperPrediction.predictedPaceSecPerKm) {
        boundary = "slow";
        return {
          flatPaceSecPerKm: upper,
          boundary,
          prediction: upperPrediction,
        };
      }
      for (let iteration = 0; iteration < 48; iteration += 1) {
        const midpoint = (lower + upper) / 2;
        const current = predict(
          midpoint,
          gradePct,
          chunk,
          mode,
          climbDistanceM,
        );
        if (current.predictedPaceSecPerKm > observedPaceSecPerKm) {
          upper = midpoint;
        } else {
          lower = midpoint;
        }
      }
      const flatPaceSecPerKm = (lower + upper) / 2;
      return {
        flatPaceSecPerKm,
        boundary,
        prediction: predict(
          flatPaceSecPerKm,
          gradePct,
          chunk,
          mode,
          climbDistanceM,
        ),
      };
    }

    function invertCompletedRunFlatPace(
      observedPaceSecPerKm,
      gradePct,
      chunk,
      mode = "Typical",
    ) {
      let lower = paceGrid[0];
      let upper = paceGrid[paceGrid.length - 1];
      const lowerPrediction = predictCompletedRun(
        lower,
        gradePct,
        chunk,
        mode,
      );
      const upperPrediction = predictCompletedRun(
        upper,
        gradePct,
        chunk,
        mode,
      );
      let boundary = null;
      if (observedPaceSecPerKm <= lowerPrediction.predictedPaceSecPerKm) {
        boundary = "fast";
        return {
          flatPaceSecPerKm: lower,
          boundary,
          prediction: lowerPrediction,
        };
      }
      if (observedPaceSecPerKm >= upperPrediction.predictedPaceSecPerKm) {
        boundary = "slow";
        return {
          flatPaceSecPerKm: upper,
          boundary,
          prediction: upperPrediction,
        };
      }
      for (let iteration = 0; iteration < 48; iteration += 1) {
        const midpoint = (lower + upper) / 2;
        const current = predictCompletedRun(
          midpoint,
          gradePct,
          chunk,
          mode,
        );
        if (current.predictedPaceSecPerKm > observedPaceSecPerKm) {
          upper = midpoint;
        } else {
          lower = midpoint;
        }
      }
      const flatPaceSecPerKm = (lower + upper) / 2;
      return {
        flatPaceSecPerKm,
        boundary,
        prediction: predictCompletedRun(
          flatPaceSecPerKm,
          gradePct,
          chunk,
          mode,
        ),
      };
    }

    function annotateClimbContext(chunks) {
      const annotated = chunks.map((chunk) => ({
        ...chunk,
        positiveClimbDistanceM: 0,
      }));
      let start = null;
      const finish = (end) => {
        if (start === null) return;
        const distance = annotated
          .slice(start, end)
          .reduce((sum, chunk) => sum + chunk.distanceM, 0);
        for (let index = start; index < end; index += 1) {
          annotated[index].positiveClimbDistanceM = distance;
        }
        start = null;
      };
      for (let index = 0; index < annotated.length; index += 1) {
        if (annotated[index].gradePct > 0) {
          if (start === null) start = index;
        } else {
          finish(index);
        }
      }
      finish(annotated.length);
      return annotated;
    }

    return {
      modelVersion: model.modelVersion,
      status: model.status,
      defaultMode: downhill.defaultMode,
      availableModes: Object.keys(downhill.availableModes),
      paceDomainSecPerKm: [paceGrid[0], paceGrid[paceGrid.length - 1]],
      gradeDomainPct: gradeDomain,
      supportedClimbDistanceM: uphill.wellSupportedThroughClimbDistanceM,
      surfaceMultipliers: model.surfaceEffortMultipliers,
      completedRunModelVersion: completedFitModel.modelVersion,
      completedRunUphillScale: completedRun.uphillScale,
      predict,
      invertFlatPace,
      predictCompletedRun,
      invertCompletedRunFlatPace,
      annotateClimbContext,
      gradeMultiplier,
      completedRunGradeMultiplier,
      surfaceFactor,
    };
  }

  window.TPLV51Engine = { create };
})();
