package com.gentlee.local

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentActionGateTest {
    @Test fun pausedGateBlocksEveryAllowedDispatcher() {
        assertFalse(AgentActionGate.actionsEnabled)
        assertFalse(AgentActionGate.mayExecute(true))
        assertFalse(AgentActionGate.mayExecute(false))
    }

    @Test fun actionRequestsAreSeparatedFromQuestions() {
        assertTrue(AgentActionGate.isActionRequest("Open WhatsApp."))
        assertTrue(AgentActionGate.isActionRequest("Tap \"Send\" in the current app."))
        assertTrue(AgentActionGate.isActionRequest("Turn off YouTube notifications."))
        assertFalse(AgentActionGate.isActionRequest("What is WhatsApp used for?"))
        assertFalse(AgentActionGate.isActionRequest("What does CM mean in Indian politics?"))
    }
}
