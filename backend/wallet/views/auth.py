from django.contrib.auth import authenticate
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from ..models import Role
from ..serializers import LoginSerializer

LANDING = {
    Role.CUSTOMER: "/customer/dashboard",
    Role.MERCHANT: "/merchant/dashboard",
    Role.ADMIN: "/admin/dashboard",
}


def user_payload(user):
    data = {"id": user.id, "username": user.username, "role": user.role, "landing": LANDING[user.role]}
    if user.role == Role.CUSTOMER and hasattr(user, "customer"):
        data["display_name"] = user.customer.full_name
    elif user.role == Role.MERCHANT and hasattr(user, "merchant"):
        data["display_name"] = user.merchant.business_name
    else:
        data["display_name"] = user.get_full_name() or "Operations Admin"
    return data


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        identifier = s.validated_data["identifier"].replace(" ", "")
        user = authenticate(request, username=identifier, password=s.validated_data["password"])
        if user is None or user.role not in LANDING:
            return Response(
                {"detail": "Invalid credentials. Please check your ID and PIN / password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        wanted = s.validated_data.get("role")
        if wanted and wanted != user.role:
            return Response(
                {"detail": f"This account cannot sign in to the {wanted.title()} portal."},
                status=status.HTTP_403_FORBIDDEN,
            )
        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        return Response(
            {"access": str(refresh.access_token), "refresh": str(refresh), "user": user_payload(user)}
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = request.data.get("refresh")
        if token:
            try:
                RefreshToken(token).blacklist()
            except TokenError:
                pass  # already expired / invalid - logout still succeeds
        return Response({"detail": "Logged out."})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(user_payload(request.user))
