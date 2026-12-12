"""
Adapts the xblock-sdk workbench for testing this repo's blocks.

- Registers the blocks under test from ``scenarios.BLOCKS``.
- Loads only ``scenarios.SCENARIOS``. The stock workbench loads the scenarios of
  every installed block, and a single broken one aborts all of them.
- Adds ``runtime.get_policy()``, which ``LegacyXmlMixin.parse_xml`` calls. Only
  edx-platform's runtime has it; there is no course policy here.
"""

from importlib.metadata import EntryPoint

from django.apps import AppConfig


class WorkbenchTestConfig(AppConfig):
    name = "workbench_app"

    def ready(self):
        from workbench import runtime_util
        from workbench import scenarios as workbench_scenarios
        from workbench.runtime import WorkbenchRuntime
        from xblock.core import XBlock

        from workbench_app.scenarios import BLOCKS, SCENARIOS

        for tag, target in BLOCKS.items():
            XBlock.extra_entry_points.append((tag, EntryPoint(name=tag, value=target, group="xblock.v1")))

        WorkbenchRuntime.get_policy = lambda self, usage_id: {}

        def init_scenarios():
            workbench_scenarios.SCENARIOS.clear()
            workbench_scenarios.WORKBENCH_KVS.clear()
            for key, xml in SCENARIOS.items():
                workbench_scenarios.add_xml_scenario(key, key, xml)

        # runtime_util imported the function by name (used by "Reset State"), so patch both.
        workbench_scenarios.init_scenarios = init_scenarios
        runtime_util.init_scenarios = init_scenarios
