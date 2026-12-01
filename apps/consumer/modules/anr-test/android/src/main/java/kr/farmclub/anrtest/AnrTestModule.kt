package kr.farmclub.anrtest

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// DEV-497 throwaway ANR test build only. Never merge.
// Blocks the Android main (UI) thread so Android records a real ANR.
class AnrTestModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AnrTest")

    AsyncFunction("blockMainThread") { ms: Int ->
      Thread.sleep(ms.toLong())
    }.runOnQueue(Queues.MAIN)
  }
}
