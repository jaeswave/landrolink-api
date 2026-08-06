#!/bin/bash
# LaundroLink API endpoint test script
# Run this AFTER starting the backend (npm start) — tests the full flow end to end.
# Usage: bash test-endpoints.sh [base_url]
# Example: bash test-endpoints.sh http://localhost:5000/api
#          bash test-endpoints.sh https://your-app.onrender.com/api   (after deploying)

BASE_URL="${1:-http://localhost:5000/api}"
PASS=0
FAIL=0

green() { echo -e "\033[0;32m$1\033[0m"; }
red() { echo -e "\033[0;31m$1\033[0m"; }

check() {
  local desc="$1"
  local status="$2"
  local expected="$3"
  if [ "$status" == "$expected" ]; then
    green "✓ PASS - $desc (status $status)"
    PASS=$((PASS+1))
  else
    red "✗ FAIL - $desc (expected $expected, got $status)"
    FAIL=$((FAIL+1))
  fi
}

echo "=================================================="
echo "Testing LaundroLink API at: $BASE_URL"
echo "=================================================="
echo ""

# --- 1. Health check ---
echo "--- Health Check ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/health")
STATUS=$(echo "$RESP" | tail -1)
check "GET /health" "$STATUS" "200"
echo ""

# --- 2. Browse providers (public, no auth needed) ---
echo "--- Browse Providers (public) ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/providers")
STATUS=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /providers" "$STATUS" "200"
PROVIDER_ID=$(echo "$BODY" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)
echo "  Found provider ID: $PROVIDER_ID"
echo ""

echo "--- Search providers by city ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/providers?city=Lagos")
STATUS=$(echo "$RESP" | tail -1)
check "GET /providers?city=Lagos" "$STATUS" "200"
echo ""

echo "--- View single provider ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/providers/$PROVIDER_ID")
STATUS=$(echo "$RESP" | tail -1)
check "GET /providers/:id" "$STATUS" "200"
echo ""

# --- 3. Auth: signup a fresh test customer ---
echo "--- Signup new customer ---"
TEST_EMAIL="test_customer_$(date +%s)@example.com"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/auth/signup" \
  -H "Content-Type: application/json" \
  -d "{\"role\":\"customer\",\"name\":\"Test Customer\",\"email\":\"$TEST_EMAIL\",\"password\":\"testpass123\"}")
STATUS=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /auth/signup (customer)" "$STATUS" "201"
CUSTOMER_TOKEN=$(echo "$BODY" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo ""

# --- 4. Auth: login with demo customer ---
echo "--- Login as demo customer ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@demo.com","password":"password123"}')
STATUS=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /auth/login (demo customer)" "$STATUS" "200"
CUSTOMER_TOKEN=$(echo "$BODY" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo ""

echo "--- Login with WRONG password (should fail) ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@demo.com","password":"wrongpassword"}')
STATUS=$(echo "$RESP" | tail -1)
check "POST /auth/login (wrong password)" "$STATUS" "401"
echo ""

# --- 5. Login as demo provider ---
echo "--- Login as demo provider ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"bisi@sparklewash.demo","password":"password123"}')
STATUS=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /auth/login (demo provider)" "$STATUS" "200"
PROVIDER_TOKEN=$(echo "$BODY" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo ""

# --- 6. Create a booking as customer ---
echo "--- Create booking (customer) ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/bookings" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -d "{\"provider_id\":\"$PROVIDER_ID\",\"service_type\":\"wash_fold\",\"fulfillment_type\":\"pickup\",\"address\":\"12 Test Street, Lagos\",\"notes\":\"Test booking from script\"}")
STATUS=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /bookings" "$STATUS" "201"
BOOKING_ID=$(echo "$BODY" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)
echo "  Created booking ID: $BOOKING_ID"
echo ""

echo "--- Create booking WITHOUT auth (should fail) ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/bookings" \
  -H "Content-Type: application/json" \
  -d "{\"provider_id\":\"$PROVIDER_ID\",\"service_type\":\"wash_fold\",\"fulfillment_type\":\"pickup\"}")
STATUS=$(echo "$RESP" | tail -1)
check "POST /bookings (no auth)" "$STATUS" "401"
echo ""

# --- 7. View bookings ---
echo "--- Customer views their bookings ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/bookings/mine" -H "Authorization: Bearer $CUSTOMER_TOKEN")
STATUS=$(echo "$RESP" | tail -1)
check "GET /bookings/mine" "$STATUS" "200"
echo ""

echo "--- Provider views incoming bookings ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/bookings/provider" -H "Authorization: Bearer $PROVIDER_TOKEN")
STATUS=$(echo "$RESP" | tail -1)
check "GET /bookings/provider" "$STATUS" "200"
echo ""

# --- 8. Provider updates booking status ---
echo "--- Provider accepts booking ---"
RESP=$(curl -s -w "\n%{http_code}" -X PATCH "$BASE_URL/bookings/$BOOKING_ID/status" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROVIDER_TOKEN" \
  -d '{"status":"accepted"}')
STATUS=$(echo "$RESP" | tail -1)
check "PATCH /bookings/:id/status" "$STATUS" "200"
echo ""

# --- 9. Chat / messages ---
echo "--- Customer sends a chat message ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/messages/$BOOKING_ID" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -d '{"body":"Hi! What time will you arrive for pickup?"}')
STATUS=$(echo "$RESP" | tail -1)
check "POST /messages/:bookingId (customer)" "$STATUS" "201"
echo ""

echo "--- Provider replies ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/messages/$BOOKING_ID" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROVIDER_TOKEN" \
  -d '{"body":"Around 3pm today!"}')
STATUS=$(echo "$RESP" | tail -1)
check "POST /messages/:bookingId (provider)" "$STATUS" "201"
echo ""

echo "--- Fetch chat thread ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/messages/$BOOKING_ID" -H "Authorization: Bearer $CUSTOMER_TOKEN")
STATUS=$(echo "$RESP" | tail -1)
check "GET /messages/:bookingId" "$STATUS" "200"
echo ""

# --- 10. Provider profile edit ---
echo "--- Provider views own profile ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/providers/me/profile" -H "Authorization: Bearer $PROVIDER_TOKEN")
STATUS=$(echo "$RESP" | tail -1)
check "GET /providers/me/profile" "$STATUS" "200"
echo ""

echo "--- Provider updates own profile ---"
RESP=$(curl -s -w "\n%{http_code}" -X PUT "$BASE_URL/providers/me/profile" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PROVIDER_TOKEN" \
  -d '{"description":"Updated via test script"}')
STATUS=$(echo "$RESP" | tail -1)
check "PUT /providers/me/profile" "$STATUS" "200"
echo ""

# --- 11. Cancel booking ---
echo "--- Create a second booking to test cancellation ---"
RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/bookings" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -d "{\"provider_id\":\"$PROVIDER_ID\",\"service_type\":\"ironing\",\"fulfillment_type\":\"dropoff\"}")
BODY=$(echo "$RESP" | sed '$d')
BOOKING_ID_2=$(echo "$BODY" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)

RESP=$(curl -s -w "\n%{http_code}" -X PATCH "$BASE_URL/bookings/$BOOKING_ID_2/cancel" \
  -H "Authorization: Bearer $CUSTOMER_TOKEN")
STATUS=$(echo "$RESP" | tail -1)
check "PATCH /bookings/:id/cancel" "$STATUS" "200"
echo ""

# --- 12. 404 handling ---
echo "--- Unknown route (should 404) ---"
RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/this-route-does-not-exist")
STATUS=$(echo "$RESP" | tail -1)
check "GET /unknown-route" "$STATUS" "404"
echo ""

# --- Summary ---
echo "=================================================="
echo "RESULTS: $PASS passed, $FAIL failed"
if [ "$FAIL" -eq 0 ]; then
  green "All endpoints working correctly! Safe to deploy."
else
  red "Some tests failed — check the output above before deploying."
fi
echo "=================================================="
